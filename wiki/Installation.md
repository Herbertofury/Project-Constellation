# Installation

## Windows 0.27.0 quick setup

Use the self-contained Windows Setup executable from the matching GitHub release. It stages sensors, registers the Rust hub and includes Computer Tools. Browser enablement remains one step per profile. See [Windows setup](https://github.com/Herbertofury/Project-Constellation/blob/main/docs/WINDOWS-SETUP.md) for the complete install, repair, rollback and lifecycle guide.


## Desktop Session History and terminals

Choose the matching Desktop asset from the same release and verify its hash in
`SHA256SUMS-v0.27.0.txt`:

| Asset | Purpose |
| --- | --- |
| `Project-Constellation-v0.27.0-Windows-Desktop-Setup.exe` | Install the integrated desktop workspace |
| `Project-Constellation-v0.27.0-Windows-Portable.zip` | Extract the workspace to a stable folder and launch `Project Constellation.exe` |
| `Constellation-0.27.0-Windows-Setup.exe` | Install the native browser hub, Computer Tools and staged browser sensors |

Open **Session history** or press **Ctrl+Shift+F**, enable local indexing, and
check source coverage. Search a phrase from a known agent conversation, inspect
its preview, and choose **Resume session** to continue in Terminal. Resuming
uses the actual provider CLI installed and authenticated on the source computer.
Explicitly configured search hosts keep their own index and permissions.

## Browser extension release install

1. Download `Project-Constellation-v0.27.0-Extension.zip` and `SHA256SUMS-v0.27.0.txt` from the matching GitHub Release.
2. Verify SHA-256 in PowerShell:

   ```powershell
   Get-FileHash .\Project-Constellation-v0.27.0-Extension.zip -Algorithm SHA256
   ```

3. Extract the ZIP to a permanent directory. Chrome expects that directory to remain available.
4. Open `chrome://extensions`.
5. Enable **Developer mode** and select **Load unpacked**.
6. Choose the extracted directory containing `manifest.json`.
7. Confirm the extension ID is `geljambmkfjkhodgkpjhnmfojkpcamig`.
8. Pin the extension, open Project Constellation, and visit **Accounts & Connections**.

Do not load the source repository root; load `build/unpacked` during development or the extracted release directory for normal use.

## Upgrade an existing unpacked installation

Keep the existing extension registered at its original permanent directory. The
stable manifest key preserves its identity; removing the extension can delete
its browser storage.

1. Export a recovery snapshot and verify the saved file. Copy the current
   unpacked directory to a separate backup location before changing its contents.
2. Download and verify the v0.27.0 extension ZIP as above, then extract it to a
   staging directory. Confirm it contains `manifest.json` at its root.
3. Replace the contents of the already-registered permanent directory with the
   verified staged contents. Keep the same directory path and retain the backup
   separately; do not merge old and new release files.
4. Open `chrome://extensions` and click **Reload** on the existing extension.
   Reload uses its registered directory; it does not select a different folder.
   Do not use **Remove** during this update.

Keep the backup until the checks below succeed. If the update cannot load,
restore the previous contents at the same registered path and reload again.

After reload:

1. Open Home and check the status bar/catalog counts.
2. Open **Accounts & Connections** and verify provider sessions.
3. Reconnect Google/GitHub only if verification reports authorization missing/expired.
4. Run **Round-trip verify** for Drive.
5. Refresh an existing ChatGPT chat and confirm Execution Pulse plus its permanent **⇄ Output Vault** control appear.

## Development install

Run `npm run build:dev`, then load `build/unpacked`. Development builds are clearly labeled and deliberately contain no OAuth configuration unless valid client IDs were provided. Use them for local UI/capture testing, not production OAuth acceptance.

## Uninstall safely

Before removing the extension, export the local brain and/or complete a verified Drive sync. Verify the resulting receipt and remote snapshot. Then remove the extension from `chrome://extensions`.
