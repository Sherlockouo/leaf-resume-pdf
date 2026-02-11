# leaf-resume-pdf

PDF generation service for leaf-resume using Puppeteer.

## Quick Start

```bash
# Install dependencies
npm install

# Development
npm run dev

# Build
npm run build

# Production
npm start
```

## Docker

```bash
# Build and run
docker-compose up -d

# View logs
docker-compose logs -f
```

## API

### POST /api/pdf

Generate PDF from URL.

**Request:**
```json
{
  "url": "http://localhost:5173/preview",
  "options": {
    "format": "A4",
    "printBackground": true,
    "waitFor": "[data-resume-canvas]"
  }
}
```

**Response:** PDF binary (Content-Type: application/pdf)

### GET /health

Health check endpoint.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| PORT | 3001 | Server port |
| ALLOWED_ORIGINS | localhost:5173,localhost:3000 | CORS allowed origins |
| URL_ALLOWED_ORIGINS | localhost:5173,localhost:3000 | Allowed URL prefixes for PDF generation |
