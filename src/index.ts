import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import puppeteer, { Browser } from "puppeteer";

const app = express();

// CORS 配置
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || [
  "http://localhost:5173",
  "http://localhost:3000",
];

app.use(
  cors({
    origin: (origin, callback) => {
      // 允许无 origin 的请求（如服务器间调用）
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error("Not allowed by CORS"));
    },
  }),
);

app.use(express.json({ limit: "100mb" }));

// 速率限制
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 分钟
  max: 10, // 最多 10 次请求
  message: { error: "Too many requests, please try again later" },
});

app.use("/api/pdf", limiter);

// 浏览器实例
let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.connected) {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-web-security",
        "--font-render-hinting=none",
      ],
    });
  }
  return browser;
}

// 健康检查
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// PDF 请求接口定义
interface PdfRequestBody {
  url: string;
  options?: {
    format?: "A4" | "Letter";
    landscape?: boolean;
    margin?: {
      top?: string;
      right?: string;
      bottom?: string;
      left?: string;
    };
    scale?: number;
    printBackground?: boolean;
    waitFor?: string;
    timeout?: number;
  };
}

// PDF 生成 API
app.post("/api/pdf", async (req, res) => {
  const { url, options = {} } = req.body as PdfRequestBody;

  if (!url) {
    return res.status(400).json({ error: "URL is required" });
  }

  // URL 白名单检查
  const urlAllowedOrigins = process.env.URL_ALLOWED_ORIGINS?.split(",") || [
    "http://localhost:5173",
    "http://localhost:3000",
  ];

  const isUrlAllowed = urlAllowedOrigins.some((origin) =>
    url.startsWith(origin),
  );
  if (!isUrlAllowed) {
    return res.status(403).json({ error: "URL not allowed" });
  }

  const startTime = Date.now();
  let page = null;

  try {
    const browserInstance = await getBrowser();
    page = await browserInstance.newPage();

    // 设置视口 (A4 at 96 DPI: 794 x 1123)
    await page.setViewport({ width: 794, height: 1123 });

    // 导航到页面
    await page.goto(url, {
      waitUntil: "networkidle0",
      timeout: options.timeout || 30000,
    });

    // 等待特定元素
    if (options.waitFor) {
      await page.waitForSelector(options.waitFor, { timeout: 10000 });
    }

    // 额外等待确保渲染完成
    await new Promise((resolve) => setTimeout(resolve, 500));

    // 生成 PDF
    const pdf = await page.pdf({
      format: options.format || "A4",
      landscape: options.landscape || false,
      printBackground: options.printBackground ?? true,
      margin: options.margin || {
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
      },
      scale: options.scale || 1,
    });

    const duration = Date.now() - startTime;
    console.log(
      `PDF generated: ${url}, duration: ${duration}ms, size: ${pdf.length} bytes`,
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=resume.pdf");
    res.end(Buffer.from(pdf));
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`PDF generation error (${duration}ms):`, error);

    res.status(500).json({
      error: "Failed to generate PDF",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  } finally {
    if (page) {
      await page.close().catch(console.error);
    }
  }
});

// HTML 转 PDF API (直接接收 HTML 内容)
interface HtmlToPdfRequestBody {
  html: string;
  options?: {
    format?: "A4" | "Letter";
    landscape?: boolean;
    margin?: {
      top?: string;
      right?: string;
      bottom?: string;
      left?: string;
    };
    scale?: number;
    printBackground?: boolean;
  };
}

app.post("/api/pdf/html", async (req, res) => {
  const { html, options = {} } = req.body as HtmlToPdfRequestBody;

  if (!html) {
    return res.status(400).json({ error: "HTML content is required" });
  }

  const startTime = Date.now();
  let page = null;

  try {
    const browserInstance = await getBrowser();
    page = await browserInstance.newPage();

    // 设置视口 (A4 at 96 DPI: 794 x 1123)
    await page.setViewport({ width: 794, height: 1123 });

    // 加载 HTML 内容
    await page.setContent(html, {
      waitUntil: "networkidle0",
      timeout: 30000,
    });

    // 额外等待确保渲染完成
    await new Promise((resolve) => setTimeout(resolve, 500));

    // 生成 PDF
    const pdf = await page.pdf({
      format: options.format || "A4",
      landscape: options.landscape || false,
      printBackground: options.printBackground ?? true,
      margin: options.margin || {
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
      },
      scale: options.scale || 1,
    });

    const duration = Date.now() - startTime;
    console.log(
      `PDF generated from HTML, duration: ${duration}ms, size: ${pdf.length} bytes`,
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=resume.pdf");
    res.end(Buffer.from(pdf));
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`PDF generation error (${duration}ms):`, error);

    res.status(500).json({
      error: "Failed to generate PDF",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  } finally {
    if (page) {
      await page.close().catch(console.error);
    }
  }
});

// 优雅关闭
async function shutdown() {
  console.log("Shutting down...");
  if (browser) {
    await browser.close();
  }
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`PDF service running on port ${PORT}`);
  console.log(`Allowed CORS origins: ${allowedOrigins.join(", ")}`);
});
