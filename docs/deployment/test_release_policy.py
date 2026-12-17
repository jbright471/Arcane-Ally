"""Run on a host with Bash; test the deployed controller's real path policy."""
import subprocess
import sys
from pathlib import Path
from shutil import which

source = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).with_name("arcane-ally-deploy.sh")).read_text()
start = source.index("RUNTIME_CHANGE=0")
end = source.index("if (( ${#BLOCKED_FILES[@]} > 0 )); then", start)
policy = source[start:end]
script = 'CHANGED_FILES=("$@")\n' + policy + '\nprintf "%s %s" "$RUNTIME_CHANGE" "${#BLOCKED_FILES[@]}"\n'
cases = {
    "server/routes/initiative.js": "1 0",
    "server/routes/prepPacks.js": "1 0",
    "server/lib/encounterData.js": "1 0",
    "server/test/encounterSafety.test.js": "0 0",
    "server/routes/initiative.js.bak": "0 1",
    "client/src/App.tsx": "1 0",
    "client/package.json": "1 0",
    "client/vite.config.ts": "1 0",
    "server/server.js": "1 0",
    "server/test/productionServerSecurity.test.js": "0 0",
    "server/test/dependencySecurity.test.js": "0 0",
    "server/test/characterInspector.test.js": "0 0",
    "server/routes/maps.js": "1 0",
    "server/lib/uvttPreview.js": "1 0",
    "server/test/uvttPreview.test.js": "0 0",
    "server/test/clientStateProjection.test.js": "0 0",
    "client/README.md": "0 0",
    "client/eslint.config.js": "0 0",
    "client/unreviewed.config.js": "0 1",
    "docs/deployment/arcane-ally-deploy.sh": "0 0",
    "server/schema.js": "0 1",
    "server/lib/restAuthorization.js": "0 1",
    "server/lib/clientStateProjection.js": "0 1",
    "server/routes/characters.js": "1 0",
    "server/routes/characters.unreviewed.js": "0 1",
    "server/lib/unreviewedHelper.js": "0 1",
    "server/package.json": "1 0",
    "server/package-lock.json": "1 0",
    "client/package-lock.json": "1 0",
    "server/package-lock.json.unreviewed": "0 1",
    "server/package.extra.json": "0 1",
    "client/pnpm-lock.yaml": "0 1",
    "Dockerfile": "1 0",
    "docker-compose.yml": "0 1",
    "server/.env": "0 1",
    "data/dnd.db": "0 1",
}
bash = which("bash")
if bash is None:
    raise SystemExit("Bash is required for release policy checks")
for path, expected in cases.items():
    actual = subprocess.check_output([bash, "-c", script, "policy-test", path], text=True)
    assert actual == expected, (path, actual, expected)
print(f"release_policy_checks={len(cases)} passed")

# Exercise the actual Compose rewrite on local fixtures.
import tempfile
rewrite = source.split('python3 - "$COMPOSE_FILE" "$CURRENT_SHA" "$TARGET_SHA" <<\'PY\'', 1)[1].split('\nPY\n', 1)[0]
old, new = "a" * 40, "b" * 40
with tempfile.TemporaryDirectory() as folder:
    fixture = Path(folder) / "compose.yml"
    for suffix in ["", "-node22-sec20261215", "-unknown"]:
        fixture.write_text(f"image: arcane-ally-backend:{old[:7]}{suffix}\ncontext: {old[:7]}\nmount: {old[:7]}\nlabel: {old}\nlabel: {old}\n")
        result = subprocess.run([sys.executable, "-c", rewrite, str(fixture), old, new], capture_output=True)
        if suffix == "-unknown":
            assert result.returncode and old in fixture.read_text()
        else:
            assert result.returncode == 0, result.stderr
            assert fixture.read_text().splitlines()[0] == "image: arcane-ally-backend:" + new[:7]
print("compose_image_checks=3 passed")
