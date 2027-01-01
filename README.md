# UTS QR Finder (Unofficial)

Author: Mridun Gupta · Last updated: 2027-01-01T19:28:48+05:30

Search Indian Railways stations by name or code and open the station QR code used for unreserved tickets in RailOne (which replaced the UTS app). Live at <https://uts-qrcode.vercel.app>.

This project is not linked to Indian Railways. Use station codes only as railway rules allow.

## Features

- One search box for station name or code, with a state filter
- Nearest stations, worked out on your device
- Saved and recent stations, shareable links, map links
- Light and dark themes, installable, and saved codes work offline

## Run it

Needs Node 22.12 or newer.

```powershell
npm install
```

```powershell
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the site into `dist/` |
| `npm test` | Runs the tests |
| `npm run add:codes -- codes.json` | Draws images for new codes from their QR text |
| `npm run verify:qr` | Decodes every QR image and reports unreadable or repeated ones |
| `npm run data:names` | Refreshes station names from OpenStreetMap |

## Adding QR codes

Every pull request is checked automatically: tests, every QR image, and the build.

Old or other station names that search should find go in `data/alt-names.json`.

1. Save the image as `qr_codes/<STATE>/<CODE>.png`. Windows reserves names such as `PRN` and `CON`, so save those as `PRN_.png`.
2. Run `npm run verify:qr` and `npm run build`.

A build stops on an invalid image, an unknown state folder or a station listed twice. Stations without an image go in `data/missing.json`.

## Layout

| Path | Contents |
| --- | --- |
| `src/` | App code, styles and service worker |
| `scripts/` | Data build, name refresh and QR check |
| `data/` | State names, station names and missing list |
| `qr_codes/` | QR images by state |

## Credits and licence

- QR codes sourced from [utsqrcode.co.in](https://utsqrcode.co.in/) and [MyStationQR](https://mystationqr.com/), with their owners' agreement. The images belong to their rights holders and are not covered by this repository's licence.
- Station names missing from OpenStreetMap come from [MyStationQR](https://mystationqr.com/) and [codingstark](https://utsqrcode.codingstark.com/), with their owners' agreement.
- Station names and locations © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. `data/station-names.json` is shared under the same licence.
- Code is under the [MIT licence](LICENSE).
