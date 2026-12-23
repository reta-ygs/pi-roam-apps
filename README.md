# Pi Roam plugins

Apps, Cloudflare Access sign-in and self-hosting tools for [Pi Roam](https://pi.dev/roam).

## Apps

| Plugin | What it does | Open after sign-in |
| --- | --- | --- |
| [App Library](plugins/home) | Browse installed apps, search by name when seven or more are listed, and optionally make the library the start screen. | `/?app=reta.home.app` |
| [Knowledge](plugins/knowledge) | Organize original documents in workspace libraries, preview text, search and restore deleted entries. The interface is in Japanese. | `/?app=reta.knowledge.app` |

<p>
  <img src="docs/home.png" width="260" alt="App Library showing Coding, Home and Knowledge in Japanese">
  <img src="docs/knowledge.png" width="260" alt="Knowledge showing sample event documents and a category filter">
</p>

## Install the apps

Clone this repository outside the Pi's plugin folders and review the revision you plan to run.
From the checkout, install either or both folders into a running Pi using its CLI.

```sh
pi-roam plugin install "$PWD/plugins/home"
pi-roam plugin install "$PWD/plugins/knowledge"
```

Each plugin uses the host's dependencies. Keep the checkout available for local folder sources.
Open **Switch app** to launch an app. Only an owner can set App Library as the start screen.
That choice affects everyone on that Pi.
Read [Knowledge storage and access](plugins/knowledge#access-and-storage) before uploading documents.

## Self-hosting and sign-in

| Component | Build and test directory | GHCR package |
| --- | --- | --- |
| Cloudflare Access sign-in and standalone installer | [plugins/cloudflare-access](plugins/cloudflare-access) | `ghcr.io/reta-ygs/pi-roam-plugins/cloudflare-access` |
| Linux server image | [deploy](deploy) | `ghcr.io/reta-ygs/pi-roam-plugins/server` |
| Kubernetes Helm chart | [deploy/charts/pi-roam](deploy/charts/pi-roam) | `oci://ghcr.io/reta-ygs/pi-roam-plugins/charts/pi-roam` |

CI here tests the installer and server on Linux amd64 and arm64 and checks the packaged chart.
Changes to each component or its release workflow on `main` trigger publication after its checks pass.
Use the [server and chart workflow](https://github.com/reta-ygs/pi-roam-plugins/actions/workflows/deploy-check.yml)
or the [installer workflow](https://github.com/reta-ygs/pi-roam-plugins/actions/workflows/cloudflare-access.yml)
to find a published commit or run a release from `main`. App-only changes do not publish images.
When publishing a package for the first time, set its visibility to Public in GitHub Packages and verify anonymous pulls.
Pin image digests and chart versions independently in your deployment.
The [Cloudflare Access setup](plugins/cloudflare-access#before-you-install) is optional and requires a protected origin.

## Development

### App Library and Knowledge

Use Node.js matching the root `package.json`. The workspace pins the development host and shares one lockfile.
Run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run check
npm test
export CHROMIUM=/path/to/chromium
npm run browser
npm run browser:both
```

The browser checks run each app separately, then verify navigation from App Library to Knowledge with both installed.
They start temporary local Pi Roam servers with synthetic data. Screenshots stay in each plugin's ignored `test-results/` directory.
Set `ROAM_TEST_CLI` to an absolute path to test a different Pi Roam CLI JavaScript entry point.

### Cloudflare Access and packaging

The installer builds from its own lockfile. Run [the plugin checks](plugins/cloudflare-access#development) in `plugins/cloudflare-access/`.
To test the installer there, run `docker buildx build --load -t plugin-installer:test .` followed by `bash test/installer.sh plugin-installer:test`.
Run [the image and Helm checks](deploy#build-and-test) in `deploy/`.
