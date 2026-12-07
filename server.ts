import http from 'node:http';
import express from 'express';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { handleRequestBreak, handleVerifyBreak } from './netlify/functions/brevoService';

dotenv.config();

const app = express();
app.use(express.json({ limit: '2mb' }));

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

function parseServerArgs(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let cliPort: number | undefined;
  let cliHost: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' || arg === '-p') {
      const next = Number(args[i + 1]);
      if (Number.isFinite(next) && next > 0) cliPort = next;
      i++;
    } else if (arg.startsWith('--port=')) {
      const next = Number(arg.slice('--port='.length));
      if (Number.isFinite(next) && next > 0) cliPort = next;
    } else if (arg === '--host') {
      if (args[i + 1] && !args[i + 1].startsWith('-')) {
        cliHost = args[i + 1];
        i++;
      } else {
        cliHost = '0.0.0.0';
      }
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length) || '0.0.0.0';
    }
  }

  const isProduction = process.env.NODE_ENV === 'production';
  const envPort = Number(process.env.PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;

  let port = cliPort;
  if (!port) {
    if (!isProduction && envPort === 8080 && process.env.NGINX_PORT === '8080') {
      port = defaultAppPort;
    } else if (Number.isFinite(envPort) && envPort > 0) {
      port = envPort;
    } else {
      port = defaultAppPort;
    }
  }

  return {
    port,
    host: cliHost || '0.0.0.0',
  };
}

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// ==============================================================================
// BREVO FOCUS BREAK REQUEST & VERIFICATION (SHARED NETLIFY / SERVER SERVICE)
// ==============================================================================

// Support both standard API routes and Netlify function routes
app.post(['/api/focus-break/request', '/.netlify/functions/request-break'], async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'client';
    const result = await handleRequestBreak(authHeader, req.body, clientIp);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    return res.status(500).json({ error: 'Server error processing break request' });
  }
});

app.post(['/api/focus-break/verify', '/.netlify/functions/verify-break'], async (req, res) => {
  try {
    const result = await handleVerifyBreak(req.body);
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    return res.status(500).json({ error: 'Server error verifying break approval code' });
  }
});

// ==============================================================================
// DAILY REGISTRY AI SUMMARY ENDPOINT
// ==============================================================================
app.post('/api/summarize-day', async (req, res) => {
  try {
    const { reflectionText } = req.body;
    if (!reflectionText || typeof reflectionText !== 'string' || !reflectionText.trim()) {
      return res.status(400).json({ error: 'Reflection text is required.' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    }

    const systemInstruction = `You are an expert personal reflection assistant. Analyze the user's daily reflection and provide a thoughtful, structured daily summary.
Base every conclusion strictly on what the user actually wrote. Never invent accomplishments, events, emotions, or progress not mentioned.
Structure your response clearly with:
1. Overview of the Day
2. Key Accomplishments
3. Activities & Progress
4. Important Lessons Learned
5. Challenges & Possible Improvements
6. Unfinished Tasks (if mentioned)
7. Suggested Priorities for Tomorrow
8. A positive, realistic closing message.`;

    const prompt = `Here is my reflection for today:\n\n${reflectionText}\n\nPlease generate a thoughtful daily summary and analysis based on the above.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const summary = response.text || 'Unable to generate summary at this moment.';
    return res.json({ summary });
  } catch (err: any) {
    console.error('[Gemini Summary API Error]:', err);
    return res.status(500).json({
      error: err?.message || 'Failed to generate AI summary. Please try again later.',
    });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const { port, host } = parseServerArgs();
  const httpServer = http.createServer(app);
  let viteInstance: ViteDevServer | null = null;

  if (!isProduction) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const viteReady: Promise<ViteDevServer> = createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled
          ? null
          : {
              ignored: ['**/dist/**', '**/.aistudio/**', '**/node_modules/**'],
            },
      },
      appType: 'spa',
    });

    viteReady
      .then(vite => {
        viteInstance = vite;
      })
      .catch(err => {
        console.error('[Apesflow Vite Startup Error]:', err);
        process.exit(1);
      });

    app.use((req, res, next) => {
      viteReady
        .then(vite => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const path = await import('path');
    const { fileURLToPath } = await import('url');
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, host, () => {
    console.log(`[Apesflow Server] Running on http://${host}:${port}`);
  });

  httpServer.on('error', err => {
    console.error('[Apesflow Server Listen Error]:', err);
    process.exit(1);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteInstance) {
        viteInstance.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer().catch(err => {
  console.error('[Apesflow Server Startup Error]:', err);
  process.exit(1);
});
