
"""Loopback-only ZMeet password accounts. HTTPS and request limits are provided by Nginx."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from contextlib import closing
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from uuid import uuid4

ORIGIN = os.environ.get('ZMEET_ACCOUNT_ORIGIN', 'https://meet.hpc.ac.zw')
DATA = Path(os.environ.get('ZMEET_ACCOUNT_DB', '/var/lib/zmeet-accounts/accounts.sqlite'))
PORT = int(os.environ.get('ZMEET_ACCOUNT_PORT', '8789'))
COOKIE = '__Host-zmeet_session'
LIFETIME = 7 * 24 * 60 * 60
MAX_BODY = 4096
CONTACT_MAX_BODY = 16384
ATTEMPT_WINDOW = 15 * 60
PASSWORD_SLOTS = threading.BoundedSemaphore(2)
DUMMY_SALT = secrets.token_bytes(16)

EMAIL = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+")
ROOM = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,79}')
TOKEN = re.compile(r'[A-Za-z0-9_-]{43}')
CONTACT_ID = re.compile(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')
CONTACT_SIZES = frozenset(('1–10', '11–50', '50+'))
RESERVED = frozenset(('api', '_api', 'landing', 'landing-api', 'http-bind', 'xmpp-websocket',
                      'colibri-ws', 'libs', 'css', 'sounds', 'fonts', 'images', 'static', 'lang',
                      'oauth', 'health'))


class Rejected(Exception):
    def __init__(self, status, message):
        self.status = status
        self.message = message


def database():
    conn = sqlite3.connect(DATA, timeout=5)
    conn.execute('PRAGMA foreign_keys = ON')
    return conn


def init_database():
    DATA.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with closing(database()) as db, db:
        db.execute('PRAGMA journal_mode = WAL')
        db.executescript("""
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL,
                salt BLOB NOT NULL, verifier BLOB NOT NULL, created INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                digest BLOB PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS attempts (
                key TEXT NOT NULL, window INTEGER NOT NULL, total INTEGER NOT NULL,
                PRIMARY KEY(key, window)
            );
            CREATE TABLE IF NOT EXISTS contact_messages (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
                company TEXT NOT NULL, team_size TEXT NOT NULL, message TEXT NOT NULL,
                created INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
            CREATE INDEX IF NOT EXISTS attempts_window ON attempts(window);
        """)


def credentials(data):
    if set(data) != {'email', 'password'} or not all(isinstance(v, str) for v in data.values()):
        raise Rejected(400, 'Enter an email address and password.')
    email = data['email'].strip().lower()
    password = data['password']
    if len(email) > 254 or not EMAIL.fullmatch(email) or '..' in email:
        raise Rejected(400, 'Enter a valid email address.')
    if not 1 <= len(password) <= 128 or any(0xD800 <= ord(char) <= 0xDFFF for char in password):
        raise Rejected(400, 'Enter a password of up to 128 characters.')
    return email, password


def hash_password(password, salt):
    return hashlib.scrypt(password.encode('utf-8'), salt=salt, n=2**17, r=8, p=1,
                          maxmem=192 * 1024 * 1024)


def digest(token):
    return hashlib.sha256(token.encode('ascii')).digest()


def throttle(ip, email, contact=False):
    now = int(time.time())
    window = now // ATTEMPT_WINDOW
    email_key = hashlib.sha256(email.encode('ascii')).hexdigest()
    keys = ([(f'contact-ip:{ip}', 15), (f'contact-email:{email_key}', 4)] if contact
            else [(f'ip:{ip}', 24), (f'email:{email_key}', 10)])
    blocked = False
    with closing(database()) as db, db:
        db.execute('DELETE FROM attempts WHERE window < ?', (window - 2,))
        for key, limit in keys:
            number = db.execute("""
                INSERT INTO attempts(key, window, total) VALUES(?, ?, 1)
                ON CONFLICT(key, window) DO UPDATE SET total = total + 1
                WHERE attempts.total < ?
                RETURNING total
            """, (key, window, limit)).fetchone()
            blocked |= number is None
    if blocked:
        raise Rejected(429, 'Too many attempts. Wait a few minutes and try again.')


def save_contact(data, ip):
    fields = ('id', 'name', 'email', 'company', 'teamSize', 'message')
    if set(data) != set(fields) or not all(isinstance(value, str) for value in data.values()):
        raise Rejected(400, 'Complete all contact form fields.')
    request_id, name, email, company, team_size, message = (data[field].strip() for field in fields)
    email = email.lower()
    if not CONTACT_ID.fullmatch(request_id) or team_size not in CONTACT_SIZES:
        raise Rejected(400, 'Choose a valid team size and try again.')
    if len(email) > 254 or not EMAIL.fullmatch(email) or '..' in email:
        raise Rejected(400, 'Enter a valid email address.')
    for value, limit in ((name, 100), (company, 140), (message, 3000)):
        if not 1 <= len(value) <= limit or any(
            char not in '\r\n\t' and (ord(char) < 32 or 0xD800 <= ord(char) <= 0xDFFF)
            for char in value
        ):
            raise Rejected(400, 'Enter a name, company, and message within the field limits.')

    record = (name, email, company, team_size, message)
    with closing(database()) as db:
        previous = db.execute(
            'SELECT name, email, company, team_size, message FROM contact_messages WHERE id = ?',
            (request_id,)
        ).fetchone()
    if previous == record:
        return
    if previous:
        raise Rejected(409, 'This submission has already been used. Edit the form and try again.')

    throttle(ip, email, contact=True)
    with closing(database()) as db, db:
        inserted = db.execute(
            '''INSERT INTO contact_messages(id, name, email, company, team_size, message, created)
               VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING''',
            (request_id, *record, int(time.time()))
        ).rowcount
        if not inserted:
            saved = db.execute(
                'SELECT name, email, company, team_size, message FROM contact_messages WHERE id = ?',
                (request_id,)
            ).fetchone()
            if saved != record:
                raise Rejected(409, 'This submission has already been used. Edit the form and try again.')


class Handler(BaseHTTPRequestHandler):
    server_version = 'ZMeetAccounts'
    sys_version = ''

    def log_message(self, *args):
        # Requests are never logged here. Nginx handles access logs.
        return

    def set_cookie(self, value, age):
        self.send_header('Set-Cookie', f'{COOKIE}={value}; Path=/; Max-Age={age}; Secure; HttpOnly; SameSite=Strict')

    def reply(self, status, data, cookie=None):
        body = json.dumps(data, separators=(',', ':')).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(body)))
        if cookie is not None:
            self.set_cookie(*cookie)
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        if self.headers.get('Origin') != ORIGIN:
            raise Rejected(403, 'This request is unavailable.')
        if self.headers.get('Transfer-Encoding') or self.headers.get_content_type() != 'application/json':
            raise Rejected(415, 'Send a JSON request.')
        try:
            size = int(self.headers.get('Content-Length', '0'))
            limit = CONTACT_MAX_BODY if self.path == '/contact' else MAX_BODY
            if not 2 <= size <= limit:
                raise Rejected(413, 'The request is too large.')
            data = json.loads(self.rfile.read(size))
        except (ValueError, UnicodeError):
            raise Rejected(400, 'Send a valid JSON request.') from None
        if not isinstance(data, dict):
            raise Rejected(400, 'Send a JSON object.')
        return data

    def session_token(self):
        try:
            cookies = SimpleCookie(self.headers.get('Cookie', ''))
            value = cookies.get(COOKIE)
            if value and TOKEN.fullmatch(value.value):
                return value.value
        except CookieError:
            pass
        return None

    def account_id(self):
        token = self.session_token()
        if not token:
            return None
        with closing(database()) as db:
            row = db.execute('SELECT account_id FROM sessions WHERE digest = ? AND expires > ?',
                             (digest(token), int(time.time()))).fetchone()
        return row[0] if row else None

    def authenticate(self, data, register):
        email, password = credentials(data)
        if register and len(password) < 15:
            raise Rejected(400, 'Use at least 15 characters for your password.')
        throttle(self.headers.get('X-Real-IP', self.client_address[0]), email)
        if not PASSWORD_SLOTS.acquire(blocking=False):
            raise Rejected(503, 'ZMeet is busy. Try again in a moment.')
        try:
            with closing(database()) as db:
                row = db.execute('SELECT id, salt, verifier FROM accounts WHERE email = ?', (email,)).fetchone()
            salt = secrets.token_bytes(16) if register else (row[1] if row else DUMMY_SALT)
            verifier = hash_password(password, salt)
            now = int(time.time())
            token = secrets.token_urlsafe(32)
            previous = self.session_token()
            with closing(database()) as db, db:
                if register:
                    cursor = db.execute("""
                        INSERT INTO accounts(email, salt, verifier, created) VALUES(?, ?, ?, ?)
                        ON CONFLICT(email) DO NOTHING RETURNING id
                    """, (email, salt, verifier, now))
                    created = cursor.fetchone()
                    cursor.close()
                    if not created:
                        raise Rejected(409, 'We could not create this account. Try signing in.')
                    account_id = created[0]
                else:
                    if not row or not hmac.compare_digest(verifier, row[2]):
                        raise Rejected(401, 'The email or password is incorrect.')
                    account_id = row[0]
                if previous:
                    db.execute('DELETE FROM sessions WHERE digest = ?', (digest(previous),))
                db.execute('DELETE FROM sessions WHERE expires <= ?', (now,))
                db.execute('INSERT INTO sessions(digest, account_id, expires) VALUES(?, ?, ?)',
                           (digest(token), account_id, now + LIFETIME))
        finally:
            PASSWORD_SLOTS.release()
        self.reply(201 if register else 200, {'signedIn': True}, (token, LIFETIME))

    def do_POST(self):
        self.connection.settimeout(8)
        try:
            data = self.read_json()
            if self.path in ('/register', '/login'):
                self.authenticate(data, register=self.path == '/register')
            elif self.path == '/contact':
                save_contact(data, self.headers.get('X-Real-IP', self.client_address[0]))
                self.reply(201, {'received': True})
            elif self.path == '/start':
                if set(data) != {'room'} or not isinstance(data['room'], str):
                    raise Rejected(400, 'Provide a room name or leave it blank.')
                if self.account_id() is None:
                    raise Rejected(401, 'Sign in to start a meeting.')
                room = data['room'].strip().lower()
                if room and (not ROOM.fullmatch(room) or room in RESERVED):
                    raise Rejected(400, 'Use up to 80 letters, numbers, hyphens or underscores.')
                self.reply(200, {'room': room or f'zmeet-{uuid4()}'})
            elif data or self.path not in ('/session', '/logout'):
                raise Rejected(404, 'This request is unavailable.')
            elif self.path == '/session':
                self.reply(200, {'signedIn': self.account_id() is not None})
            else:
                token = self.session_token()
                if token:
                    with closing(database()) as db, db:
                        db.execute('DELETE FROM sessions WHERE digest = ?', (digest(token),))
                self.reply(200, {'signedIn': False}, ('', 0))
        except Rejected as error:
            self.reply(error.status, {'message': error.message})
        except (sqlite3.Error, ValueError):
            message = ('The contact inbox is temporarily unavailable.' if self.path == '/contact'
                       else 'Accounts are temporarily unavailable. Try again shortly.')
            self.reply(503, {'message': message})
        except (TimeoutError, BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        self.reply(405, {'message': 'Use POST for account requests.'})


if __name__ == '__main__':
    os.umask(0o077)
    init_database()
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
