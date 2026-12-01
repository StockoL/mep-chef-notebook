param(
  [int[]]$Versions = @(1..14),
  # Where the fixtures are written. Defaults to the committed fixture folder.
  [string]$OutDir = (Join-Path $PSScriptRoot '..\..\src\data\mepImport\fixtures')
)
# Regenerates the historical Mep backup fixtures (see src/data/mepImport/fixtures/README.md).
# For each schema version: check out the LAST commit at that version in a temporary detached
# worktree, borrow this checkout's node_modules through a junction, copy generate-fixture.ts in
# as a test, and run it with that commit's own code, which writes the version's own export.
# Run from PowerShell (Vitest misbehaves under Git Bash on the F: drive).
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$OutDir = (New-Item -ItemType Directory -Force $OutDir).FullName
$work = Join-Path ([IO.Path]::GetTempPath()) 'mep-fixture-worktrees'
New-Item -ItemType Directory -Force $work | Out-Null
# First commit at each schema version; the last commit at version n is the parent of the first at n+1.
$first = @{ 2='697ffc9'; 3='043b407'; 4='ab2cc50'; 5='48c4b7d'; 6='d808710'; 7='e3c00a6'; 8='df0b007'; 9='eee8afa'; 10='f7f37d8'; 11='c346961'; 12='36ae244'; 13='51e8404'; 14='5acab7b' }
foreach ($n in $Versions) {
  if ($n -eq 14) { $commit = (git -C $repo rev-parse 'mep-baseline-2026-12^{commit}') } else { $commit = (git -C $repo rev-parse "$($first[$n + 1])^") }
  $wt = Join-Path $work ("wt-v{0:D2}" -f $n)
  $out = Join-Path $OutDir ("mep-v{0:D2}-synthetic.zip" -f $n)
  if (Test-Path $wt) { cmd /c rmdir (Join-Path $wt 'node_modules') 2>$null; git -C $repo worktree remove --force $wt }
  git -C $repo worktree add --detach $wt $commit 2>&1 | Out-Null
  New-Item -ItemType Junction -Path (Join-Path $wt 'node_modules') -Target (Join-Path $repo 'node_modules') | Out-Null
  Copy-Item (Join-Path $PSScriptRoot 'generate-fixture.ts') (Join-Path $wt 'src\zz-fixture.test.ts')
  $env:FX_OUT = $out
  $env:FX_COMMIT = $commit
  Push-Location $wt
  try { $log = & node .\node_modules\vitest\vitest.mjs run src/zz-fixture.test.ts 2>&1 | Out-String } finally { Pop-Location }
  Write-Output ("v{0:D2} {1} written={2}" -f $n, $commit.Substring(0, 7), (Test-Path $out))
  if (-not (Test-Path $out)) { Write-Output ($log -split "`n" | Select-String -Pattern 'Error|FAIL' | Select-Object -First 8) }
  # Unlink the borrowed node_modules first, so removing the worktree can never touch the real one.
  cmd /c rmdir (Join-Path $wt 'node_modules')
  git -C $repo worktree remove --force $wt
}
git -C $repo worktree prune
