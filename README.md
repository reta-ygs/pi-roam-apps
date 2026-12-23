# Pi Roam apps

Two independently installable plugins for [Pi Roam](https://pi.dev/roam).

| Plugin | What it does | Open after sign-in |
| --- | --- | --- |
| [App Library](plugins/home) | Browse installed apps, search by name when seven or more are listed, and optionally make the library the start screen. | `/?app=reta.home.app` |
| [Knowledge](plugins/knowledge) | Organize original documents in workspace libraries, preview text, search and restore deleted entries. The interface is in Japanese. | `/?app=reta.knowledge.app` |

<p>
  <img src="docs/home.png" width="260" alt="App Library showing Coding, Home and Knowledge in Japanese">
  <img src="docs/knowledge.png" width="260" alt="Knowledge showing sample event documents and a category filter">
</p>

## Install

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

## Development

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

The browser checks run each plugin separately, then verify navigation from App Library to Knowledge with both installed.
They start temporary local Pi Roam servers with synthetic data. Screenshots stay in each plugin's ignored `test-results/` directory.
Set `ROAM_TEST_CLI` to an absolute path to test a different Pi Roam CLI JavaScript entry point.
