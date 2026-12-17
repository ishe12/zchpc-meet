# VoxMeet by ZCHPC

VoxMeet is the Zimbabwe Centre for High Performance Computing’s browser-based meeting site. It combines a WebGL landing page, account-backed room creation, and native Jitsi meetings with a branded lobby and meeting room.

[Open the live site](https://meet.hpc.ac.zw/) · [System guide for the earlier interface (PDF)](docs/ZMeet-System-Guide.pdf) · [HTML source](docs/system-guide.html)

![VoxMeet landing page on desktop](docs/screens/voxmeet-landing.png)

The system guide covers deployment, theme preferences, minutes, recording, and support. Screenshots in the guide show the previous interface.

## What works today

- Sign in to create a Jitsi room. Guests can join with a room name or link.
- Preview and configure camera, microphone, speakers, and background before joining.
- Chat through Jitsi’s native room chat on desktop and mobile browsers.
- Open the Meeting Minutes panel, where confirmed transcript entries can be searched and exported when a trusted transcriber supplies them.
- Submit a contact message to the private staff inbox.
- Use the self-hosted English and Shona speech tools when the gateway is configured.

Transcription and recording require an explicit start from the meeting controls. The legacy room-history service is independent of transcripts.

## Source map

| Path | Role |
| --- | --- |
| `site/landing/` | Live landing HTML, CSS, JavaScript, and public assets |
| `site/landing/assets/zmeet-prejoin-v1/` | Branding around Jitsi’s native pre-join controls |
| `site/landing/assets/zmeet-call-v1/` | Call layout, chat presentation, and the transcript panel |
| `site/jitsi/` | Public web overlays for the packaged Jitsi frontend |
| `services/accounts/` | Account sessions, room creation and the private contact inbox |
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

Open [the local preview](http://127.0.0.1:4173/landing/). Account, contact and room actions require the corresponding services on a deployed server. [Deployment guide](deploy/README.md)

The build generates Tailwind CSS for the landing page and prepares the pinned GSAP files used by the previous landing design. The current landing page renders its globe with WebGL and uses Google Fonts.

## Contributing

Fork the repo, make your change on a branch, and open a pull request. Describe what changed and how you tested it. For user interface changes, include desktop and phone screenshots and check keyboard navigation, reduced motion, and the Start and Join paths.

Merging changes on GitHub does not deploy them. Operators deploy an approved commit to the VM.

## Licensing

The Jitsi submodule retains its upstream Apache 2.0 license and notices. The project code is distributed under [Apache 2.0](LICENSE). Third-party assets retain their own terms. [GSAP license](https://gsap.com/standard-license/) · [Lucide license](site/landing/assets/voxmeet-story-v1/LUCIDE-LICENSE.txt)

## Local recording and Shona

In Chat, open Meeting Minutes. A moderator can select English or Shona (beta) and start minutes with consent. Shona read-aloud plays typed text or the first 260 characters of key remarks through ZCHPC. It does not translate text. Use headphones to avoid microphone feedback.

Record video saves meeting audio and a grid of up to nine available video streams on the moderator's device. Everyone must agree first. A chat notice announces recording. Keep the tab open and visible, stop before leaving and check the downloaded WebM or MP4. A new participant, loss of moderator rights or the 96 MB per-file limit stops recording. Start another file to continue. The browser keeps the current recording in memory until it stops. Closing or refreshing the tab can lose it.
