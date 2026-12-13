# ring-recorder

Records a short clip from your Ring doorbell or cameras to local disk every
time Ring sends a notification: a doorbell press ("ding") and, optionally,
motion. No Ring Protect subscription needed; it uses live view, which is free.

It uses the unofficial [`ring-client-api`](https://github.com/dgreif/ring)
library. Video still travels through Ring's servers, so it needs an internet
connection, and Ring's end-to-end encryption must be **off**.

There is a much more sophisticated soluation at
["https://github.com/m4rcelnoel/ring-off"](https://github.com/m4rcelnoel/ring-off)
that I found after Claude and I got this working.

## How it works

1. Logs in with a saved Ring refresh token.
2. Registers for push notifications, the same ones your phone gets.
3. On a ding or motion event, opens a live stream and saves
   `CLIP_SECONDS` of it, e.g.
   `/var/lib/ring-recorder/recordings/2026-12-09_14-03-27_Front_Door_ding.mp4`
   (times are UTC).
4. Records one clip per camera at a time. A ding usually also fires motion,
   so the second event is skipped.
5. Every hour, deletes clips older than `RETENTION_DAYS`.
6. Saves the new refresh token whenever Ring rotates it.

Expect the first 1–3 seconds of each event to be missed while the stream
connects.

## Install on Linux (systemd)

Needs Node.js 20, 22 or 24, and ffmpeg.

```bash
# 1. Packages (Debian/Ubuntu shown)
sudo apt install ffmpeg            # plus Node 24 from nodesource or your distro

# 2. A dedicated user with no login shell
sudo useradd --system --home-dir /var/lib/ring-recorder --shell /usr/sbin/nologin ring-recorder
sudo install -d -o ring-recorder -g ring-recorder -m 750 /var/lib/ring-recorder

# 3. The code
sudo mkdir -p /opt/ring-recorder
sudo cp -r package.json package-lock.json src /opt/ring-recorder/
cd /opt/ring-recorder
# --ignore-scripts: skips a dependency's install script that downloads its
# own ffmpeg binary; we use the distro's ffmpeg instead.
sudo npm ci --omit=dev --ignore-scripts

# 4. Get a refresh token (asks for your Ring email, password and 2FA code).
#    It prints a line like  "refreshToken": "eyJydCI6..."
npx ring-auth-cli

# 5. Save it, readable only by the service. Paste the whole line from step 4
#    (or just the part inside the second pair of quotes), then press Enter.
#    The sed keeps only the token itself.
read -rs RING_TOKEN
printf '%s\n' "$RING_TOKEN" | sed -E 's/^.*"([^"]+)"[[:space:]]*,?[[:space:]]*$/\1/' | sudo install -o ring-recorder -g ring-recorder -m 600 /dev/stdin /var/lib/ring-recorder/refresh-token
unset RING_TOKEN

# 6. Optional settings
sudo cp deploy/ring-recorder.env.example /etc/ring-recorder.env

# 7. Start it
sudo cp deploy/ring-recorder.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ring-recorder
journalctl -u ring-recorder -f
```

You should see `Watching Front Door (dings and motion)`. Press the doorbell
to test.

## Settings

Set these in `/etc/ring-recorder.env`. All are optional.

| Variable         | Default                                 | Notes                      |
|------------------|-----------------------------------------|----------------------------|
| `RECORDINGS_DIR` | `/var/lib/ring-recorder/recordings`     | Absolute path              |
| `TOKEN_FILE`     | `/var/lib/ring-recorder/refresh-token`  | Absolute path              |
| `FFMPEG_PATH`    | `/usr/bin/ffmpeg`                       | Absolute path              |
| `CLIP_SECONDS`   | `30`                                    | 5–300                      |
| `RETENTION_DAYS` | `14`                                    | 1–3650                     |
| `RECORD_MOTION`  | `true`                                  | `false` = doorbell presses only |

The systemd unit only lets the service write under `/var/lib/ring-recorder`.
If you move `RECORDINGS_DIR` somewhere else, add `ReadWritePaths=<dir>` to
the unit.

## Troubleshooting

- **No motion events:** turn on motion alerts for that device in the Ring app.
- **`Refresh token is missing or malformed` or an auth error:** run step 4
  and step 5 again. The file should hold the token itself; the
  `"refreshToken": "..."` line that `ring-auth-cli` prints is also accepted.
- **Battery doorbells:** every event starts a live stream, which drains the
  battery noticeably. Consider `RECORD_MOTION=false`.

## Development

```bash
npm install
npm test        # Jest, with coverage
npm run lint    # ESLint
```

`src/main.js` only wires the modules together and talks to the real Ring
service, so it has no unit tests. All other modules have full or near-full
coverage.

## Known dependency advisories

`npm audit` (December 2026) reports:

- **`ip` (high, GHSA-2p57-rm9w-gvfp), via `werift` via `ring-client-api`:**
  `ip.isPublic()` misclassifies some addresses. No fixed version of `ip`
  exists. Here it is used only for WebRTC address handling of outgoing
  streams, not for access-control decisions. It is accepted for now; check
  again when `ring-client-api` 15 is released.
- **`tar` (high) via `ffmpeg-for-homebridge`:** forced to the patched 8.x
  with an `overrides` entry in `package.json`. Its install script also does
  not run, because of `--ignore-scripts`.
- **`glob` / `minimatch` (moderate), via Jest:** development only, not
  installed with `--omit=dev`.
