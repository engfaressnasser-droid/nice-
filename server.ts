import crypto from 'crypto';
import express from 'express';
import { initializeApp } from 'firebase/app';
import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseConfig | null {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseConfig;
  } catch {
    return null;
  }
}

function isValidIdentifier(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

function generateOrderNumber(): string {
  const now = new Date();
  const hrs = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  const rand = crypto.randomInt(100, 999);
  return `NM-${hrs}${mins}-${rand}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const cfg = loadFirebaseConfig();
  let serverDb: ReturnType<typeof getFirestore> | null = null;
  if (cfg) {
    const firebaseApp = initializeApp(cfg, 'server-worker');
    serverDb = getFirestore(firebaseApp, cfg.firestoreDatabaseId);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, firestoreReady: Boolean(serverDb) });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      appUrl: process.env.APP_URL || '',
    });
  });

  app.post('/api/orders', async (req, res) => {
    try {
      if (!serverDb) {
        res.status(500).json({ error: 'إعدادات قاعدة البيانات غير مكتملة.' });
        return;
      }

      const { tableId, items, customerName, customerNotes, customerUid } =
        req.body || {};

      if (!isValidIdentifier(tableId)) {
        res.status(400).json({ error: 'معرف الطاولة غير صالح.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
        res
          .status(400)
          .json({ error: 'يجب أن يحتوي الطلب على منتج واحد على الأقل.' });
        return;
      }

      const [tableSnap, settingsSnap] = await Promise.all([
        getDoc(doc(serverDb, 'tables', tableId)),
        getDoc(doc(serverDb, 'settings', 'default')).catch(() => null),
      ]);

      if (!tableSnap.exists()) {
        res.status(404).json({ error: 'عذراً، هذه الطاولة غير مسجلة في النظام.' });
        return;
      }
      const tableData = tableSnap.data();
      if (tableData.active !== true) {
        res.status(400).json({ error: 'عذراً، هذه الطاولة غير نشطة حالياً.' });
        return;
      }

      const settingsData = settingsSnap?.exists() ? settingsSnap.data() : null;
      if (settingsData && settingsData.acceptingOrders === false) {
        res
          .status(400)
          .json({ error: 'الكافيه متوقف مؤقتاً عن استقبال الطلبات.' });
        return;
      }

      const serviceFeePercent =
        settingsData && typeof settingsData.serviceFeePercent === 'number'
          ? Math.max(0, Math.min(30, settingsData.serviceFeePercent))
          : 0;

      const productCache = new Map<string, Record<string, unknown>>();
      const validatedItems: Array<{
        productId: string;
        productName: string;
        productNameEn?: string;
        quantity: number;
        unitPrice: number;
        selectedSize?: string;
        extras: string[];
        notes: string;
      }> = [];

      let subtotal = 0;

      for (const reqItem of items) {
        if (!reqItem || !isValidIdentifier(reqItem.productId)) {
          res.status(400).json({ error: 'معرف أحد المنتجات غير صالح.' });
          return;
        }
        const qty = Math.floor(Number(reqItem.quantity));
        if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: 'كمية أحد المنتجات غير صالحة.' });
          return;
        }

        let product = productCache.get(reqItem.productId);
        if (!product) {
          const pSnap = await getDoc(
            doc(serverDb, 'products', reqItem.productId)
          );
          if (!pSnap.exists()) {
            res
              .status(400)
              .json({ error: 'أحد المنتجات المطلوبة لم يعد موجوداً.' });
            return;
          }
          product = pSnap.data() as Record<string, unknown>;
          productCache.set(reqItem.productId, product);
        }

        if (product.available !== true || product.archived === true) {
          res.status(400).json({
            error: `المنتج "${String(product.nameAr || '')}" غير متاح حالياً.`,
          });
          return;
        }

        const basePrice = Math.max(0, Number(product.price) || 0);
        const sizes = Array.isArray(product.sizes)
          ? (product.sizes as Array<{
              id?: string;
              nameAr?: string;
              priceDelta?: number;
            }>)
          : [];
        const extrasList = Array.isArray(product.extras)
          ? (product.extras as Array<{
              id?: string;
              nameAr?: string;
              price?: number;
            }>)
          : [];

        let sizeDelta = 0;
        let selectedSizeName: string | undefined;
        if (reqItem.selectedSizeId) {
          const matchedSize = sizes.find(
            (s) =>
              s.id === reqItem.selectedSizeId ||
              s.nameAr === reqItem.selectedSizeId
          );
          if (!matchedSize) {
            res.status(400).json({ error: 'الحجم المختار غير صالح.' });
            return;
          }
          sizeDelta = Number(matchedSize.priceDelta) || 0;
          selectedSizeName = String(matchedSize.nameAr || '');
        } else if (sizes.length > 0) {
          sizeDelta = Number(sizes[0].priceDelta) || 0;
          selectedSizeName = String(sizes[0].nameAr || '');
        }

        const reqExtras = Array.isArray(reqItem.selectedExtraIds)
          ? (reqItem.selectedExtraIds as unknown[])
          : [];
        const matchedExtraNames: string[] = [];
        let extrasSum = 0;
        for (const exId of reqExtras) {
          if (typeof exId !== 'string') continue;
          const found = extrasList.find(
            (e) => e.id === exId || e.nameAr === exId
          );
          if (!found) {
            res.status(400).json({ error: 'إحدى الإضافات المختارة غير صالحة.' });
            return;
          }
          extrasSum += Math.max(0, Number(found.price) || 0);
          matchedExtraNames.push(String(found.nameAr || ''));
        }

        const unitPrice =
          Math.round((basePrice + sizeDelta + extrasSum) * 100) / 100;
        subtotal += unitPrice * qty;

        validatedItems.push({
          productId: String(product.id || reqItem.productId),
          productName: String(product.nameAr || ''),
          productNameEn: product.nameEn ? String(product.nameEn) : undefined,
          quantity: qty,
          unitPrice,
          selectedSize: selectedSizeName,
          extras: matchedExtraNames,
          notes:
            typeof reqItem.notes === 'string'
              ? reqItem.notes.trim().slice(0, 200)
              : '',
        });
      }

      const roundedSubtotal = Math.round(subtotal * 100) / 100;
      const serviceFee =
        Math.round(roundedSubtotal * (serviceFeePercent / 100) * 100) / 100;
      const total = Math.round((roundedSubtotal + serviceFee) * 100) / 100;

      const trackingToken = `nt_${crypto.randomBytes(18).toString('hex')}`;
      const orderNumber = generateOrderNumber();

      const firestorePayload = {
        orderNumber,
        trackingToken,
        tableId,
        tableNumber: Number(tableData.tableNumber),
        customerName:
          typeof customerName === 'string'
            ? customerName.trim().slice(0, 80)
            : '',
        customerNotes:
          typeof customerNotes === 'string'
            ? customerNotes.trim().slice(0, 240)
            : '',
        customerUid: typeof customerUid === 'string' ? customerUid : null,
        items: validatedItems.map((it) => {
          const clean: Record<string, unknown> = {
            productId: it.productId,
            productName: it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            extras: it.extras,
            notes: it.notes,
          };
          if (it.productNameEn) clean.productNameEn = it.productNameEn;
          if (it.selectedSize) clean.selectedSize = it.selectedSize;
          return clean;
        }),
        subtotal: roundedSubtotal,
        serviceFee,
        total,
        status: 'pending',
        paymentStatus: 'unpaid',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(serverDb, 'orders', trackingToken), firestorePayload);

      res.status(201).json({
        orderId: trackingToken,
        trackingToken,
        orderNumber,
        order: {
          id: trackingToken,
          ...firestorePayload,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      });
    } catch (err) {
      console.error('Server order creation error:', err);
      res.status(500).json({ error: 'تعذر حفظ الطلب في قاعدة البيانات.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NICE MART server running at http://localhost:${port}`);
  });
}

startServer();
