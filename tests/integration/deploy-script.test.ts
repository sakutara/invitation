import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

const REAL_SCRIPT = join(__dirname, '..', '..', 'scripts', 'deploy.sh');

let base: string;
let remote: string;
let work: string;

function git(cwd: string, args: string[]): string {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

function write(rel: string, content: string): void {
  const p = join(work, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

function runDeploy(): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync('bash', [join(work, 'scripts', 'deploy.sh')], {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...process.env,
      SKIP_BUILD: '1',
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function commitCount(): number {
  return Number(git(work, ['rev-list', '--count', 'HEAD']));
}

function seedPages(): void {
  write('docs/index.html', '<!doctype html><title>home</title>');
  write('docs/thiep-moi/index.html', '<!doctype html><title>invite</title>');
  write('docs/dang-ky/index.html', '<!doctype html><title>rsvp</title>');
  write('docs/chuc-phuc/index.html', '<!doctype html><title>wish</title>');
  write('docs/assets/app.js', 'console.log(1);');
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'deploy-script-'));
  remote = join(base, 'remote.git');
  work = join(base, 'work');
  mkdirSync(remote);
  git(remote, ['init', '--bare', '--quiet']);
  git(remote, ['symbolic-ref', 'HEAD', 'refs/heads/main']);

  mkdirSync(work);
  git(work, ['init', '--quiet']);
  git(work, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(work, ['remote', 'add', 'origin', remote]);

  mkdirSync(join(work, 'scripts'));
  copyFileSync(REAL_SCRIPT, join(work, 'scripts', 'deploy.sh'));
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);
  write('src/unrelated.txt', 'source file, not published');
  write('README.md', 'project');
  git(work, ['add', '-A']);
  git(work, ['commit', '--quiet', '-m', 'init']);
  git(work, ['push', '--quiet', 'origin', 'main']);
  git(work, ['branch', '--quiet', '--set-upstream-to=origin/main', 'main']);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('deploy script', () => {
  it('publishing.deploy.commit: commits only docs/ on main and pushes main only', () => {
    seedPages();
    // an unrelated staged file must not end up in the deploy commit
    write('src/staged.txt', 'staged but unrelated');
    git(work, ['add', 'src/staged.txt']);
    const before = commitCount();

    const r = runDeploy();
    expect(r.status, r.stderr).toBe(0);
    expect(commitCount()).toBe(before + 1);

    const files = git(work, ['show', '--name-only', '--format=', 'HEAD']).split('\n').filter(Boolean);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(f.startsWith('docs/')).toBe(true);

    expect(readFileSync(join(work, 'docs', 'CNAME'), 'utf8').trim()).toBe('invitation.fiddle.vn');
    const nojekyll = join(work, 'docs', '.nojekyll');
    expect(existsSync(nojekyll)).toBe(true);
    expect(statSync(nojekyll).size).toBe(0);

    const localMain = git(work, ['rev-parse', 'main']);
    const remoteRefs = git(work, ['ls-remote', '--refs', 'origin']).split('\n').filter(Boolean);
    expect(remoteRefs).toEqual([`${localMain}\trefs/heads/main`]);
  });

  it('publishing.deploy.unchanged: nothing to publish exits 0 without a new commit', () => {
    seedPages();
    expect(runDeploy().status).toBe(0);
    const after1 = commitCount();
    const remoteBefore = git(work, ['ls-remote', 'origin', 'refs/heads/main']);

    const r = runDeploy();
    expect(r.status, r.stderr).toBe(0);
    expect(commitCount()).toBe(after1);
    expect(git(work, ['ls-remote', 'origin', 'refs/heads/main'])).toBe(remoteBefore);
  });

  it('publishing.deploy.missing-page: missing required page exits non-zero with no commit', () => {
    seedPages();
    rmSync(join(work, 'docs', 'dang-ky', 'index.html'));
    const before = commitCount();

    const r = runDeploy();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('docs/dang-ky/index.html');
    expect(commitCount()).toBe(before);
    const remoteRefs = git(work, ['ls-remote', '--refs', 'origin']).split('\n').filter(Boolean);
    expect(remoteRefs.length).toBe(1);
  });

  it('refuses to deploy when the current branch is not main', () => {
    seedPages();
    git(work, ['checkout', '--quiet', '-b', 'task/x']);
    const before = commitCount();

    const r = runDeploy();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/not main/);
    expect(commitCount()).toBe(before);
    const remoteRefs = git(work, ['ls-remote', '--refs', 'origin']).split('\n').filter(Boolean);
    expect(remoteRefs.length).toBe(1);
  });
});
