# App Library

An optional start screen for Pi Roam. It lists other registered apps that opt into the app switcher, using their own icons and localized names. The built-in Home still opens the tour and model settings where available.

Open **Switch app → App Library** or `/?app=reta.home.app` after signing in. To make it the landing page for everyone on this Pi, an owner must explicitly select **Set as start app**. Restore Home on the same screen, or choose any listed app under Preferences → This Pi → Start app. Change the start app before uninstalling the plugin. Installing it alone never changes a preference.

This is a web-only plugin. It uses the host's app registry, navigation and owner-only start app setting. It does not provide access to any workspace or store user data. The local development host pins a patched semver for GHSA-rfgr-cjwv-66j6.

For development, run `npm ci --ignore-scripts` and `npm run check` at the repository root. Use `CHROMIUM=/path/to/chromium npm run browser --workspace plugins/home` to test this plugin on a disposable Pi.
