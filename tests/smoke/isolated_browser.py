"""A disposable Chromium with real, unemulated tab visibility."""
from contextlib import contextmanager
import os, pathlib, subprocess, time

# Playwright's regular launch enables focus emulation on every controlled page.
# Attach without those overrides to a browser owned only by this fixture, with
# an empty temporary profile and an ephemeral loopback debugging port. This
# preserves Chromium's real tab visibility instead of mocking document.hidden.
@contextmanager
def isolated_browser(playwright, profile, *, extension_root=None, headful=None):
    if headful is None:headful=os.environ.get('PROJECT_CONSTELLATION_HEADFUL') == '1'
    args=[os.environ.get('PROJECT_CONSTELLATION_CHROMIUM') or playwright.chromium.executable_path,
        f'--user-data-dir={profile}','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
        '--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--no-sandbox']
    if extension_root is not None:
        args.extend([f'--disable-extensions-except={extension_root}',f'--load-extension={extension_root}'])
    if not headful:args.append('--headless=new')
    args.append('about:blank')
    log_path=pathlib.Path(profile)/'browser.log'
    browser=None
    with log_path.open('wb') as log:
        process=subprocess.Popen(args,stdout=log,stderr=subprocess.STDOUT)
        try:
            endpoint_path=pathlib.Path(profile)/'DevToolsActivePort'
            deadline=time.monotonic()+15
            while True:
                try:
                    endpoint=endpoint_path.read_text().splitlines()
                    port=int(endpoint[0])
                    if 0<port<65536 and len(endpoint)>1 and endpoint[1].startswith('/devtools/browser/'):
                        break
                except (FileNotFoundError,ValueError,IndexError):
                    pass
                if process.poll() is not None or time.monotonic()>=deadline:
                    raise RuntimeError('Isolated Chromium did not start: '+log_path.read_text(errors='replace')[-6000:])
                time.sleep(.05)
            browser=playwright.chromium.connect_over_cdp(f'ws://127.0.0.1:{port}{endpoint[1]}',no_defaults=True)
            assert len(browser.contexts)==1,'Fixture must use the unmodified default browser context.'
            yield browser.contexts[0]
        finally:
            try:
                if browser is not None:browser.close()
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill();process.wait(timeout=5)

