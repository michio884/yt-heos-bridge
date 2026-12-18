import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '../node_modules/yt-cast-receiver/dist/lib');

if (!fs.existsSync(pkgRoot)) {
  console.log('[patch-yt-cast-receiver] yt-cast-receiver not installed yet, skipping.');
  process.exit(0);
}

function patchFile(relPath, replacements) {
  const fullPath = path.join(pkgRoot, relPath);
  let content = fs.readFileSync(fullPath, 'utf-8');
  let changed = false;

  for (const { marker, find, replace } of replacements) {
    if (content.includes(marker)) {
      continue; // already patched
    }
    if (!content.includes(find)) {
      throw new Error(`[patch-yt-cast-receiver] Pattern not found in ${relPath}: ${find.slice(0, 80)}`);
    }
    content = content.replace(find, replace);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(fullPath, content, 'utf-8');
    console.log(`[patch-yt-cast-receiver] Patched ${relPath}`);
  }
}

// 1. Constants.js: request screenIdSecret when generating screen ID
patchFile('Constants.js', [
  {
    marker: 'enable_screen_id_secret_generation=true',
    find: 'GENERATE_SCREEN_ID: `${YOUTUBE_BASE_URL}/api/lounge/pairing/generate_screen_id`,',
    replace:
      'GENERATE_SCREEN_ID: `${YOUTUBE_BASE_URL}/api/lounge/pairing/generate_screen_id?enable_screen_id_secret_generation=true`,',
  },
]);

// 2. app/BindParams.js: store and send screenId + screenIdSecret
patchFile('app/BindParams.js', [
  {
    marker: 'this.screenIdSecret = context.screenIdSecret;',
    find: `    updateWithMdxContext(context) {
        if (context.deviceId) {
            this.id = context.deviceId;
        }
    }`,
    replace: `    updateWithMdxContext(context) {
        if (context.deviceId) {
            this.id = context.deviceId;
        }
        if (context.screenId) {
            this.screenId = context.screenId;
        }
        if (context.screenIdSecret) {
            this.screenIdSecret = context.screenIdSecret;
        }
    }`,
  },
  {
    marker: '...(this.screenIdSecret ? { screenIdSecret: this.screenIdSecret } : {}),',
    find: `            loungeIdToken: this.loungeIdToken,`,
    replace: `            loungeIdToken: this.loungeIdToken,
            ...(this.screenIdSecret ? { screenIdSecret: this.screenIdSecret } : {}),
            ...(this.screenId ? { screenId: this.screenId } : {}),`,
  },
]);

// 3. app/PairingCodeRequestService.js: send screenIdSecret + screenId
patchFile('app/PairingCodeRequestService.js', [
  {
    marker: "'screenIdSecret': __classPrivateFieldGet(this, _PairingCodeRequestService_screen",
    find: `        'device_id': __classPrivateFieldGet(this, _PairingCodeRequestService_bindParams, "f").id
    });`,
    replace: `        'device_id': __classPrivateFieldGet(this, _PairingCodeRequestService_bindParams, "f").id,
        ...(__classPrivateFieldGet(this, _PairingCodeRequestService_screen, "f").secret ? {
            'screenIdSecret': __classPrivateFieldGet(this, _PairingCodeRequestService_screen, "f").secret,
            'screenId': __classPrivateFieldGet(this, _PairingCodeRequestService_screen, "f").id
        } : {})
    });`,
  },
]);

// 4. app/Session.js: parse JSON screenId + screenIdSecret, persist in mdxContext, send on registerPairingCode, guard oldRPC
patchFile('app/Session.js', [
  {
    marker: 'storedMdxContext?.screenId && storedMdxContext?.screenIdSecret',
    find: `            if (storedMdxContext?.screenId) {
                __classPrivateFieldGet(this, _Session_screen, "f").id = storedMdxContext.screenId;
                isScreenIdFromDataStore = true;
            }`,
    replace: `            if (storedMdxContext?.screenId && storedMdxContext?.screenIdSecret) {
                __classPrivateFieldGet(this, _Session_screen, "f").id = storedMdxContext.screenId;
                __classPrivateFieldGet(this, _Session_screen, "f").secret = storedMdxContext.screenIdSecret;
                isScreenIdFromDataStore = true;
            }`,
  },
  {
    marker: 'if (!__classPrivateFieldGet(this, _Session_screen, "f").id || !__classPrivateFieldGet(this, _Session_screen, "f").secret)',
    find: `            if (!__classPrivateFieldGet(this, _Session_screen, "f").id) {
                __classPrivateFieldGet(this, _Session_screen, "f").id = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_generateScreenId).call(this);
            }`,
    replace: `            if (!__classPrivateFieldGet(this, _Session_screen, "f").id || !__classPrivateFieldGet(this, _Session_screen, "f").secret) {
                const generated = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_generateScreenId).call(this);
                __classPrivateFieldGet(this, _Session_screen, "f").id = generated.screenId;
                __classPrivateFieldGet(this, _Session_screen, "f").secret = generated.screenIdSecret;
                __classPrivateFieldGet(this, _Session_bindParams, "f").updateWithMdxContext(generated);
            }`,
  },
  {
    marker: 'const generatedRetry = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_generateScreenId)',
    find: `                __classPrivateFieldGet(this, _Session_screen, "f").id = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_generateScreenId).call(this);
                loungeToken = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_getLoungeToken).call(this);`,
    replace: `                const generatedRetry = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_generateScreenId).call(this);
                __classPrivateFieldGet(this, _Session_screen, "f").id = generatedRetry.screenId;
                __classPrivateFieldGet(this, _Session_screen, "f").secret = generatedRetry.screenIdSecret;
                __classPrivateFieldGet(this, _Session_bindParams, "f").updateWithMdxContext(generatedRetry);
                loungeToken = await __classPrivateFieldGet(this, _Session_instances, "m", _Session_getLoungeToken).call(this);`,
  },
  {
    marker: "'screenIdSecret': __classPrivateFieldGet(this, _Session_screen, \"f\").secret",
    find: `            'device_id': __classPrivateFieldGet(this, _Session_bindParams, "f").id
        });`,
    replace: `            'device_id': __classPrivateFieldGet(this, _Session_bindParams, "f").id,
            ...(__classPrivateFieldGet(this, _Session_screen, "f").secret ? {
                'screenIdSecret': __classPrivateFieldGet(this, _Session_screen, "f").secret,
                'screenId': __classPrivateFieldGet(this, _Session_screen, "f").id
            } : {})
        });`,
  },
  {
    marker: 'oldRPC?.removeAllListeners();',
    find: `        oldRPC.removeAllListeners();
        oldRPC.close();`,
    replace: `        oldRPC?.removeAllListeners();
        oldRPC?.close();`,
  },
  {
    marker: 'const parsed = JSON.parse(raw);',
    find: `        const screenId = await response.text();
        __classPrivateFieldGet(this, _Session_logger, "f").debug(\`[yt-cast-receiver] (\${__classPrivateFieldGet(this, _Session_client, "f").name}) Obtained screen ID: \${screenId}\`);
        return screenId;`,
    replace: `        const raw = await response.text();
        let screenId = raw;
        let screenIdSecret;
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.screenId === 'string') {
                screenId = parsed.screenId;
                screenIdSecret = typeof parsed.screenIdSecret === 'string' ? parsed.screenIdSecret : undefined;
            }
        }
        catch {
            // Fallback for plain-text screenId responses
        }
        __classPrivateFieldGet(this, _Session_logger, "f").debug(\`[yt-cast-receiver] (\${__classPrivateFieldGet(this, _Session_client, "f").name}) Obtained screen ID: \${screenId}\`);
        return { screenId, screenIdSecret };`,
  },
  {
    marker: 'screenIdSecret: __classPrivateFieldGet(this, _Session_screen, "f").secret',
    find: `        deviceId: __classPrivateFieldGet(this, _Session_bindParams, "f").id,
        screenId: __classPrivateFieldGet(this, _Session_screen, "f").id`,
    replace: `        deviceId: __classPrivateFieldGet(this, _Session_bindParams, "f").id,
        screenId: __classPrivateFieldGet(this, _Session_screen, "f").id,
        screenIdSecret: __classPrivateFieldGet(this, _Session_screen, "f").secret`,
  },
]);

console.log('[patch-yt-cast-receiver] Done.');
