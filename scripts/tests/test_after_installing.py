"""The commands of the After installing page, run as the page gives them with `aws` stubbed by a
shell script that logs each call: nobody gets an account, a role or a subscription after a lookup
that failed, even one that printed something first."""

import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
PAGE = ROOT / "docs/guide/after-installing.md"

AWS = """\
#!/usr/bin/env bash
echo "aws $*" >> "$STUB_LOG"
# Version 1 of the AWS CLI reads only the second of these.
for region in "$AWS_REGION" "$AWS_DEFAULT_REGION"; do
  [ "$region" = "<the Region>" ] || echo "no Region" >> "$STUB_LOG"
done
case "$*" in
  *"$STUB_FAILS"*) printf '%s' "$STUB_PRINTS"; echo "An error occurred" >&2; exit 254 ;;
  *"AWS::Cognito::UserPool"*) echo "us-west-2_Pool" ;;
  *"AccessAdmins"*) echo "arn:aws:sns:us-west-2:1:Admins" ;;
  *"SiteDomain"*) echo "d111.cloudfront.net" ;;
  *"CuratorTopic"*) echo "arn:aws:sns:us-west-2:1:Curators" ;;
  *"admin-get-user"*) echo "user-1" ;;
esac
"""


def _blocks(heading: str) -> str:
    """Every command block under the page's `## heading`, one after the other."""
    section = PAGE.read_text(encoding="utf-8").split(f"\n## {heading}\n", 1)[1].split("\n## ", 1)[0]
    blocks = re.findall(r"^( *)```bash\n(.*?)^ *```", section, re.S | re.M)
    return "".join(re.sub(f"(?m)^{indent}", "", block) for indent, block in blocks)


def _run(
    tmp_path: Path, shell: str, script: str, fails: str = "no call", prints: str = ""
) -> tuple[list[str], str]:
    path = shutil.which(shell)
    if path is None:
        pytest.skip(f"{shell} is not installed")
    (tmp_path / "aws").write_text(AWS, encoding="utf-8")
    (tmp_path / "aws").chmod(0o755)
    log = tmp_path / "calls.log"
    log.write_text("")
    result = subprocess.run(
        [path, "-c", f"{script}\necho still here"],
        env={
            "PATH": f"{tmp_path}:{os.environ['PATH']}",
            "STUB_LOG": str(log),
            "STUB_FAILS": fails,
            "STUB_PRINTS": prints,
        },
        capture_output=True,
        text=True,
    )
    assert result.stdout.endswith("still here\n")
    calls = log.read_text().splitlines()
    assert "no Region" not in calls
    return calls, result.stdout


# A list that comes in pages can print what it found and then fail on the next page.
PRINTS = pytest.mark.parametrize("prints", ["", "found-then-failed\n"])
SHELLS = pytest.mark.parametrize("shell", ["bash", "zsh"])
START = "Before you start"
ADMIN = "3. Make the first admin and sign in"
CURATORS = "4. Subscribe the curators, yourself included"


@SHELLS
def test_the_admin_gets_an_account_three_roles_and_the_admins_notices(
    tmp_path: Path, shell: str
) -> None:
    calls, _ = _run(tmp_path, shell, _blocks(START) + _blocks(ADMIN))

    assert sum("admin-create-user --user-pool-id us-west-2_Pool" in call for call in calls) == 1
    groups = {call.split("--group-name ")[1] for call in calls if "--group-name" in call}
    assert groups == {"admin", "curator", "contributor"}
    assert any("sns subscribe --topic-arn arn:aws:sns:us-west-2:1:Admins" in c for c in calls)


@SHELLS
def test_a_curator_is_subscribed_to_their_own_messages_and_everyones(
    tmp_path: Path, shell: str
) -> None:
    # Only the page's first block comes before, as in a new terminal.
    calls, _ = _run(tmp_path, shell, _blocks(START) + _blocks(CURATORS))

    (call,) = [call for call in calls if "sns subscribe" in call]
    assert "--topic-arn arn:aws:sns:us-west-2:1:Curators" in call
    assert """FilterPolicy='{"audience": ["user-1", "all"]}'""" in call


@SHELLS
@PRINTS
@pytest.mark.parametrize("fails", ["AWS::Cognito::UserPool", "AccessAdmins"])
def test_no_admin_is_made_after_a_failed_lookup(
    tmp_path: Path, shell: str, fails: str, prints: str
) -> None:
    script = _blocks(START) + "pool=old\nadmins=old\n" + _blocks(ADMIN)
    calls, said = _run(tmp_path, shell, script, fails, prints)

    assert len(calls) == 2
    assert all("list-stack-resources" in call for call in calls)
    assert "Nothing was done" in said


@SHELLS
@PRINTS
@pytest.mark.parametrize("fails", ["AWS::Cognito::UserPool", "CuratorTopic", "admin-get-user"])
def test_nobody_is_subscribed_after_a_failed_lookup(
    tmp_path: Path, shell: str, fails: str, prints: str
) -> None:
    # Values an earlier curator left behind don't stand in for the ones that weren't found.
    script = _blocks(START) + "pool=old\ntopic=old\nuser=old\n" + _blocks(CURATORS)
    calls, said = _run(tmp_path, shell, script, fails, prints)

    assert not [call for call in calls if "sns subscribe" in call]
    assert "Nobody was subscribed" in said
