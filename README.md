# ZCHPC Meet

ZMeet is the Zimbabwe Centre for High Performance Computing’s browser-based meeting site. It layers a branded landing page, room preparation, and an in-call collaboration interface over Jitsi Meet.

[System guide with screenshots (PDF)](docs/ZMeet-System-Guide.pdf) · [HTML source](docs/system-guide.html) · [Open the live site](https://meet.zchpc.ac.zw/)

![ZMeet landing page on desktop](docs/zmeet-landing.png)

Open docs/system-guide.html in a browser with the screens folder alongside it. The guide covers joining, hosting, theme preferences, minutes, recording, deployment and support. The monitor button restores automatic device appearance. The landing account client requires the separate ZMeet account service on the host.

## What works today

- Create a Jitsi room or join with a room name or link.
- Preview and configure camera, microphone, speakers, and background before joining.
- Chat through Jitsi’s native room chat on desktop and mobile browsers.
- Open the Meeting Minutes panel, where confirmed transcript entries can be searched and exported when a trusted transcriber supplies them.
- Run the self-hosted English speech recognizer on the VM. It accepts PCM over a loopback WebSocket and has passed a synthetic-audio test.

Jitsi’s live-audio gateway and the host-owned transcript archive are pending. The app does not start transcribing calls by default. The legacy room-history service is independent of transcripts.

## Source map

| Path | Role |
| --- | --- |
| `site/landing/` | Live landing HTML, CSS, JavaScript, and public assets |
| `site/landing/assets/zmeet-prejoin-v1/` | Branding around Jitsi’s native pre-join controls |
| `site/landing/assets/zmeet-call-v1/` | Call layout, chat presentation, and the transcript panel |
| `site/jitsi/` | Public web overlays for the packaged Jitsi frontend |
| `services/asr/` | Loopback Vosk recognizer, smoke test, and systemd unit |
| `services/meeting-history/` | Legacy Node room-history service source |
| `upstream/jitsi-meet/` | Official Jitsi source pinned to the matching release |
| `deploy/` | Deployment snippets and instructions |

The VM runs Jitsi Meet **2.0.10655-1** with web package **1.0.8936-1**. The upstream submodule is tagged `jitsi-meet_10655`. [Jitsi release](https://github.com/jitsi/jitsi-meet/releases/tag/jitsi-meet_10655)

## Preview the landing page

Use Node.js 22 or newer.

```sh
git clone --recurse-submodules https://github.com/ishe12/zchpc-meet.git
cd zchpc-meet
npm ci
npm run build
npm run preview
```

Open [the local preview](http://127.0.0.1:4173/landing/). The static preview serves the landing page. Room links, media, and chat require a running Jitsi deployment. Review the [deployment guide](deploy/README.md) for the full setup.

The build generates Tailwind CSS and copies the exact pinned GSAP browser scripts from the npm package. The browser loads those scripts only when the desktop effects need them. The landing page also uses Google Fonts.

## Contributing

Fork the repo, make your change on a branch, and open a pull request. Describe what changed and how you tested it. For user interface changes, include desktop and phone screenshots and check keyboard navigation, reduced motion, and the Start and Join paths.

Merging changes on GitHub does not deploy them. Operators deploy an approved commit to the VM.

## Licensing

The Jitsi submodule retains its upstream Apache 2.0 license and notices. The ZMeet project code in this repository is distributed under [Apache 2.0](LICENSE). Third-party packages retain their own terms, including [GSAP](https://gsap.com/standard-license/). ZCHPC names and marks identify the project and remain subject to their applicable trademark rights.

## Local recording and Shona

In Chat, open Meeting Minutes. A moderator can select English or Shona (beta) and start minutes with consent. Shona read-aloud plays typed text or the first 260 characters of key remarks through ZCHPC. It does not translate text. Use headphones to avoid microphone feedback.

Record video saves meeting audio and a grid of up to nine available video streams on the moderator's device. Everyone must agree first. A chat notice announces recording. Keep the tab open and visible, stop before leaving and check the downloaded WebM or MP4. A new participant, loss of moderator rights or the 96 MB per-file limit stops recording. Start another file to continue. The browser keeps the current recording in memory until it stops. Closing or refreshing the tab can lose it.
