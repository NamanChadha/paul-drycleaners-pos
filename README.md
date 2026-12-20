# Paul Drycleaners POS

The Windows and macOS desktop app includes its own Electron runtime and local Node server. Install the Windows x64 EXE or open the DMG for your Mac and drag the app to Applications. Launch **Paul Drycleaners POS**. The old Start Paul Drycleaners.cmd opens a separate browser database.

## First use

1. Set the admin password on the shop owner's computer. Use at least 12 characters. An existing custom password still works. Set a separate reception password in Settings before handing the counter to staff. Lock the POS before leaving it unattended.
2. Check the order count, last receipt number, next number, balances, service prices and shop details. Use Settings → Edit settings to change rates or turn off instructions.
3. Open Printer Settings. Choose the installed queue for the HP Laser 1008w and the BluPrint Unnati TT. Receipts default to A5 portrait and tags to 38.1 × 38.1 mm. The dimensions are in millimetres. Save and test each queue with real paper. Printer choices are local to the computer.
4. Use Save & preview to inspect a receipt or change to full receipt mode. Save & Print All uses the existing preprinted pad mode and prints one label per garment piece. Submitted jobs can still fail at the printer. Check the operating system queue and reprint only the missing document from Orders.
5. On a Mac, use the CUPS option for a queue if the driver ignores the custom dimensions. Match the dimensions of the saved Untitled preset. Explicit invalid paper errors on tag jobs fall back to CUPS automatically. Uncertain failures require a manual check to avoid double prints.

## Staff and sofa bookings

Admins can add staff in Staff. Select a person to record a holiday in hours, half days or full days, extra hours, salary paid or an advance. Use the month picker or All time to review entries. Salary and advance figures are separate cash payments. An advance is not automatically deducted from salary. Staff records are independent of sign-in accounts.

Admin and reception accounts can add and edit Sofa Bookings. Record the booking date, customer name, phone, address and seat count. Search and filter the list to see the seat total for matching bookings. Booked jobs contribute to the dashboard count until completed or cancelled.

Use the JSON transfer backup to move staff and bookings. Restoring an older transfer file without these sections keeps the current staff and bookings. The CSV sales report excludes payroll and bookings.

## Data and recovery

The Electron database is stored per operating system account.

- Windows uses `%APPDATA%\Paul Drycleaners POS\data\paul-drycleaners-data.json`.
- macOS uses `~/Library/Application Support/Paul Drycleaners POS/data/paul-drycleaners-data.json`.
- Local printer preferences live beside the data folder in `printers.json`.

The same app name and ID must be retained across upgrades. Existing desktop data is read in place. The app keeps 10 recent prior versions, 30 daily snapshots on days with changes and separate before-restore files. Use **Settings → Open automatic backups**. An unreadable database pauses startup and offers recovery. Preserve a copy of the damaged file before recovery.

To migrate a browser installation, download its transfer file or use its original data/paul-drycleaners-data.json. For a browser-only installation export from that same browser profile. Save a transfer file from the destination first. In Settings select the restore option, check the record counts and confirm only if the source is authoritative. Restore replaces records and shop settings, keeping the destination accounts. It does not merge two shops. A raw database recovery at startup restores accounts from the snapshot. CSV exports are reports and cannot restore a shop.

Keep a separate encrypted off-device backup and test recovery. The database, transfer files and local snapshots contain customer information in plaintext. Old backups may also contain old passwords. Protect access to the computer, use disk encryption, restrict the backup directory and retire legacy passwords. A local OS user with filesystem access can change local files. This app is intended for a single trusted counter. No cloud sync or multi-terminal reconciliation is provided.

## Development

Use Node 24 on a development computer. Keep the development profile separate from live shop data. The desktop app serves only the built frontend over a random loopback port. Its database operations use the preload bridge. Browser development uses a separate store and has no desktop access controls. Do not deploy the browser development server as a production service.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:desktop
npm run desktop
```

The hidden desktop smoke test uses an isolated profile and simulated print queues. The logged simulated receipt error is expected. It checks login, pricing UI, printer discovery UI, duplicate submission, PDF sizes and counts, persistence and reopening. Run packaging only after tests and build pass.

```sh
npm run dist:win -- --publish never
npm run dist:mac -- --publish never
```

Run the Windows command on Windows and the Mac command on macOS. Local builds in release/ are for testing. No Node installation is required at the counter.

## Signed distribution

The GitHub Actions workflow runs Windows and macOS builds on native runners. Manual dispatch creates downloadable test artifacts. A protected version tag matching package.json runs the signed build and creates a draft release after both builds succeed. Use a clean checkout. Protect the repository, restrict release tags and review changes to dependencies and workflows before signing.

Configure repository signing secrets in GitHub Actions. Keep certificate files and credentials out of the project.

| Secret | Value |
| --- | --- |
| WIN_CERTIFICATE | Base64-encoded Windows signing PFX for a compatible exportable certificate |
| WIN_CERTIFICATE_PASSWORD | Windows certificate password |
| MAC_CERTIFICATE | Base64-encoded Developer ID Application P12 |
| MAC_CERTIFICATE_PASSWORD | Mac certificate password |
| APPLE_ID | Apple account for notarization |
| APPLE_APP_SPECIFIC_PASSWORD | App-specific password |
| APPLE_TEAM_ID | Developer team identifier |

Use a compatible signing service instead of an exported key if required by the certificate provider. Validate the Windows publisher, macOS signing and notarization, both Mac architectures, and clean install and upgrade paths before publishing. Test a complete restore and actual printers on each platform. Review all assets and update manifests before promoting the draft. Confirm the release feed is accessible without embedding a token. The configured feed is NamanChadha/paul-drycleaners-pos. Never upload the entire release directory, data folder or a personal project checkout.

Signed workflow builds enable electron-updater at startup and every six hours. The user can install a downloaded update and restart or defer. The Mac ZIP accompanies the DMG for updates. Local test builds disable updates. Review [electron-builder update requirements](https://www.electron.build/docs/features/auto-update/) before changing release formats.

## Commercial release checks

- Verify the receipt layout on actual stationery including long orders, custom paper, empty rolls, unplugged printers, queue pauses, and cancellations.
- Test an upgrade from a signed older build to a signed newer build with a disposable populated profile, including a declined restart. Verify balances, payments and next receipt numbers.
- Test recovery with a real off-device backup. Establish a password recovery process, retention policy and a support procedure for failed saves.
- Review access controls, customer privacy, code signing, dependency licenses and local billing requirements before sale. Test large datasets on representative hardware. Whole-file JSON writes and snapshots are synchronous and can slow down with large histories.
