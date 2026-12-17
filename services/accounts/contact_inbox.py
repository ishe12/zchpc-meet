"""Read recent VoxMeet contact submissions from a privileged shell on the VM."""

import argparse
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timezone


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=25, choices=range(1, 501), metavar='1–500')
    args = parser.parse_args()
    database = 'file:/var/lib/zmeet-accounts/accounts.sqlite?mode=ro'
    with closing(sqlite3.connect(database, uri=True)) as connection:
        connection.row_factory = sqlite3.Row
        rows = connection.execute(
            'SELECT * FROM contact_messages ORDER BY created DESC, id DESC LIMIT ?', (args.limit,)
        )
        for row in rows:
            message = dict(row)
            message['created'] = datetime.fromtimestamp(message['created'], timezone.utc).isoformat()
            print(json.dumps(message, ensure_ascii=True))


if __name__ == '__main__':
    main()
