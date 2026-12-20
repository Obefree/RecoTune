#!/usr/bin/env node
/**
 * Reads the running Metro manifest and prints the exp:// URL for Expo Go.
 * Usage: node scripts/print-expo-go-url.mjs [port]
 */
import http from 'http';

const port = process.argv[2] || process.env.EXPO_PORT || 8081;

const req = http.get(`http://localhost:${port}`, (res) => {
  const host = res.headers['expo-server-root-url'] || `exp://localhost:${port}`;
  console.log(host.replace(/^http/, 'exp'));
  process.exit(0);
});

req.on('error', (err) => {
  console.error(`Metro not running on port ${port}: ${err.message}`);
  process.exit(1);
});

req.setTimeout(5000, () => {
  console.error(`Timeout: Metro not responding on port ${port}`);
  req.destroy();
  process.exit(1);
});
