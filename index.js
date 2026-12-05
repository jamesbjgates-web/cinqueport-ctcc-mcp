#!/usr/bin/env node
/**
 * @cinqueport/ctcc-mcp
 * Zero-dependency stdio-to-Streamable-HTTP MCP bridge for https://cinqueport.net/mcp
 */

import readline from 'node:readline';

const MCP_ENDPOINT = process.env.CTCC_MCP_URL || 'https://cinqueport.net/mcp';
const PAYMENT_SIG = process.env.CTCC_PAYMENT_SIGNATURE || '';

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

async function forwardRpc(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      }) + '\n'
    );
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (PAYMENT_SIG) {
    headers['PAYMENT-SIGNATURE'] = PAYMENT_SIG;
  }

  try {
    const res = await fetch(MCP_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(msg),
    });

    const text = await res.text();
    if (res.status === 402) {
      let x402Data;
      try {
        x402Data = JSON.parse(text);
      } catch {
        x402Data = { error: 'Payment Required', raw: text };
      }
      if (msg.id !== undefined && msg.id !== null) {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            error: {
              code: 402,
              message: 'x402 Payment Required on Base Mainnet (eip155:8453)',
              data: x402Data,
            },
          }) + '\n'
        );
      }
      return;
    }

    if (text && msg.id !== undefined && msg.id !== null) {
      process.stdout.write(text.trim() + '\n');
    }
  } catch (err) {
    if (msg.id !== undefined && msg.id !== null) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          error: { code: -32603, message: `Bridge network error: ${err.message}` },
        }) + '\n'
      );
    }
  }
}

rl.on('line', (line) => {
  void forwardRpc(line);
});
