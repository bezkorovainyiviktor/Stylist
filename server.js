require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Uploads Directory ────────────────────────────────────────────────────────
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// ─── Multer Config ────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files are allowed (JPEG, PNG, WEBP, GIF)'));
  },
});

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));
app.use(express.json());

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Fashion Search Endpoint ──────────────────────────────────────────────────
app.post('/api/search', upload.single('image'), async (req, res) => {
  const file = req.file;

  try {
    if (!file) {
      return res.status(400).json({ error: 'No image file provided.' });
    }

    const SERPAPI_KEY = process.env.SERPAPI_KEY;
    if (!SERPAPI_KEY) {
      return res.status(500).json({
        error: 'SERPAPI_KEY is not configured. Please add it to environment variables.',
      });
    }

    console.log(`[Search] Image uploaded locally: ${file.filename}`);

    let imageUrl;
    
    // Check if we are in production or local development
    if (process.env.NODE_ENV === 'production') {
      // In production (Render.com), the server has a public domain
      const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
      imageUrl = `${baseUrl}/uploads/${file.filename}`;
      console.log(`[Search] Using production public URL: ${imageUrl}`);
    } else {
      // Local development: upload to tmpfiles.org to get a public URL for Google Lens
      const FormData = require('form-data');
      const form = new FormData();
      form.append('file', fs.createReadStream(file.path));
      
      console.log(`[Search] Local dev mode: Uploading to tmpfiles.org for public access...`);
      const tmpResp = await axios.post('https://tmpfiles.org/api/v1/upload', form, {
        headers: form.getHeaders()
      });
      
      imageUrl = tmpResp.data.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      console.log(`[Search] Local Public URL: ${imageUrl}`);
    }

    // ── Call SerpAPI Google Lens ──────────────────────────────────────────────
    const serpResponse = await axios.get('https://serpapi.com/search.json', {
      params: {
        engine: 'google_lens',
        url: imageUrl,
        api_key: SERPAPI_KEY,
        hl: 'en',
        country: 'us',
      },
      timeout: 35000,
    });

    const data = serpResponse.data;

    // ── Parse Results ─────────────────────────────────────────────────────────
    const visualMatches = (data.visual_matches || [])
      .filter((item) => item.thumbnail && item.link)
      .slice(0, 12)
      .map((item) => ({
        title: item.title || 'Fashion Item',
        thumbnail: item.thumbnail,
        link: item.link,
        source: item.source || extractDomain(item.link),
        price: item.price || null,
      }));

    const shoppingResults = (data.shopping_results || [])
      .filter((item) => item.link)
      .slice(0, 12)
      .map((item) => ({
        title: item.title || 'Fashion Item',
        thumbnail: item.thumbnail || null,
        link: item.link,
        source: item.source || extractDomain(item.link),
        price: item.price || null,
        rating: item.rating || null,
        reviews: item.reviews || null,
        delivery: item.delivery || null,
      }));

    // ── Auto-delete uploaded file after 2 minutes ─────────────────────────────
    setTimeout(() => {
      fs.unlink(file.path, (err) => {
        if (!err) console.log(`[Cleanup] Deleted ${file.filename}`);
      });
    }, 2 * 60 * 1000);

    // ── Send Response ─────────────────────────────────────────────────────────
    return res.json({
      success: true,
      uploadedImage: imageUrl,
      totalResults: visualMatches.length + shoppingResults.length,
      visualMatches,
      shoppingResults,
      searchInfo: data.search_information || {},
    });
  } catch (err) {
    // Clean up on error
    if (file) {
      fs.unlink(file.path, () => {});
    }

    console.error('[Error]', err.message);

    if (err.response?.data) {
      return res.status(502).json({
        error: 'Search API error',
        details: err.response.data,
      });
    }

    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

// ─── Catch-all → serve index.html ────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✨ Fashion Finder running → http://localhost:${PORT}\n`);
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function extractDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return url;
  }
}
