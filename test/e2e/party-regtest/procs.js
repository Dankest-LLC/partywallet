// Copyright (C) 2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// PartyWallet fork layer (not part of upstream xchain-wallet).

// Child processes of a regtest run: the SSH tunnel, the CORS shim and the static server.
//
// Every process started here is recorded by pid, and stopPids signals only those pids.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PORTS, REMOTE, sshHost } from './venue.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Resolve true when nothing listens on 127.0.0.1:port. */
export function portFree(port) {
    return new Promise((resolve) => {
        const socket = net.connect({ host: '127.0.0.1', port });
        socket.once('connect', () => { socket.destroy(); resolve(false); });
        socket.once('error', () => resolve(true));
    });
}

/** Wait until 127.0.0.1:port accepts a connection, or throw naming the process. */
export async function waitPort(port, label, child, timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (child && child.exitCode !== null) {
            throw new Error(`${label} exited with code ${child.exitCode} before port ${port} opened`);
        }
        if (!(await portFree(port))) return;
        await sleep(250);
    }
    throw new Error(`${label} did not open port ${port} within ${timeoutMs} ms`);
}

/** Refuse to start when any port of the block is already taken. */
export async function assertBlockFree() {
    const taken = [];
    for (const [name, port] of Object.entries(PORTS)) {
        if (!(await portFree(port))) taken.push(`${name}:${port}`);
    }
    if (taken.length) {
        throw new Error(`regtest port block is in use (${taken.join(', ')}); `
            + 'stop the other run or set PW_REGTEST_PORT_BASE to a free block.');
    }
}

function logStream(dir, name) {
    fs.mkdirSync(dir, { recursive: true });
    return fs.openSync(path.join(dir, `${name}-${Date.now()}.log`), 'a');
}

/** Open one ssh -N tunnel carrying every remote service of the venue. */
export async function startTunnel(logDir) {
    const forwards = [
        [PORTS.btcRpc, REMOTE.btcRpc],
        [PORTS.cpApi, REMOTE.cpApi],
        [PORTS.dogeRpc, REMOTE.dogeRpc],
        [PORTS.xdpRpc, REMOTE.xdpRpc],
    ].flatMap(([local, remote]) => ['-L', `127.0.0.1:${local}:127.0.0.1:${remote}`]);
    const out = logStream(logDir, 'tunnel');
    const child = spawn('ssh', [
        '-N', '-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes',
        '-o', 'ServerAliveInterval=15', '-o', 'ConnectTimeout=15',
        ...forwards, sshHost(),
    ], { stdio: ['ignore', out, out] });
    for (const port of [PORTS.btcRpc, PORTS.cpApi, PORTS.dogeRpc, PORTS.xdpRpc]) {
        await waitPort(port, 'ssh tunnel', child, 45_000);
    }
    return child.pid;
}

/** Start the CORS shim; upstream ports can be overridden for a forced-failure run. */
export async function startShim(logDir) {
    const upstream = { cp: PORTS.cpApi, xdp: PORTS.xdpRpc, doge: PORTS.dogeRpc };
    for (const pair of (process.env.PW_REGTEST_SHIM_UPSTREAM || '').split(',').filter(Boolean)) {
        const [name, port] = pair.split('=');
        if (!(name in upstream) || !Number(port)) throw new Error(`bad PW_REGTEST_SHIM_UPSTREAM entry ${pair}`);
        upstream[name] = Number(port);
    }
    const pairs = [
        `${PORTS.shimCp}:${upstream.cp}`,
        `${PORTS.shimXdp}:${upstream.xdp}`,
        `${PORTS.shimDoge}:${upstream.doge}`,
    ].join(',');
    const out = logStream(logDir, 'shim');
    const child = spawn(process.execPath, [path.join(HERE, 'cors-shim.js'), pairs], { stdio: ['ignore', out, out] });
    for (const port of [PORTS.shimCp, PORTS.shimXdp, PORTS.shimDoge]) await waitPort(port, 'CORS shim', child);
    return child.pid;
}

/** Serve a built dist folder on the block's web port. */
export async function startServer(distDir, logDir) {
    const out = logStream(logDir, 'serve');
    const child = spawn(process.execPath, [path.join(HERE, 'static-server.js'), distDir, String(PORTS.web)], { stdio: ['ignore', out, out] });
    await waitPort(PORTS.web, 'static server', child);
    return child.pid;
}

/** Signal each recorded pid, then confirm it is gone. Returns pids still alive. */
export async function stopPids(pids) {
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGTERM');
    for (let i = 0; i < 40 && pids.some(alive); i += 1) await sleep(100);
    for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGKILL');
    await sleep(200);
    return pids.filter(alive);
}
