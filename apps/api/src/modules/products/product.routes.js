import express from 'express';
import { createProductSchemas, PERMISSIONS as P } from '@supershop/shared';
import { requireAnyPermission, requirePermission } from '../../middleware/authorize.js';
import { createRateLimiter, LIMITS } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import * as c from './product.controller.js';

/**
 * Mounted at `/api/v1/products`.
 *  GET    /public/:slug   PUBLIC — active product in one language (?lang | cookie | Accept-Language)
 *  GET    /public-sitemap?page=  PUBLIC — `{ slug, updatedAt }` of active products (sitemap.xml)
 *  GET    /lookup?code=   product.view — scanned barcode / SKU → variant + product summary
 *  GET    /variants?q=    product.view | purchase.* | inventory.view — variant picker (SKU/barcode/name)
 *  POST   /barcodes       product.create | product.update — { count } new internal EAN-13 codes
 *  GET    /               product.view — ?page&limit&sort&q(name/slug/SKU/barcode)&status&categoryId&brandId&supplierId
 *  GET    /:id            product.view (cost only with product.viewCost)
 *  POST   /               product.create — product + variants (cost needs product.viewCost)
 *  PATCH  /:id            product.update — partial; `variants` = complete set
 *  DELETE /:id            product.delete — soft delete
 */
export function createProductRouter({ schemas = createProductSchemas() } = {}) {
  const r = express.Router();
  const id = validate({ params: schemas.idParam });

  r.get(
    '/public/:slug',
    validate({ params: schemas.slugParam, query: schemas.publicQuery }),
    c.publicGet,
  );
  r.get('/public-sitemap', validate({ query: schemas.sitemapQuery }), c.sitemap);
  r.get(
    '/lookup',
    requirePermission(P.PRODUCT_VIEW),
    validate({ query: schemas.lookupQuery }),
    c.lookup,
  );
  r.get(
    '/variants',
    requireAnyPermission(P.PRODUCT_VIEW, P.PURCHASE_VIEW, P.PURCHASE_MANAGE, P.INVENTORY_VIEW),
    validate({ query: schemas.variantSearchQuery }),
    c.variants,
  );
  r.post(
    '/barcodes',
    requireAnyPermission(P.PRODUCT_CREATE, P.PRODUCT_UPDATE),
    createRateLimiter({
      name: 'barcode-generate',
      ...LIMITS.barcodeGenerate,
      key: (req) => req.access?.staffId,
    }),
    validate({ body: schemas.barcodeGenerate }),
    c.generateBarcodes,
  );
  r.get('/', requirePermission(P.PRODUCT_VIEW), validate({ query: schemas.listQuery }), c.list);
  r.get('/:id', requirePermission(P.PRODUCT_VIEW), id, c.get);
  r.post('/', requirePermission(P.PRODUCT_CREATE), validate({ body: schemas.create }), c.create);
  r.post(
    '/bulk-delete',
    requirePermission(P.PRODUCT_DELETE),
    validate({ body: schemas.bulkDelete }),
    c.bulkRemove,
  );
  r.patch(
    '/:id',
    requirePermission(P.PRODUCT_UPDATE),
    validate({ params: schemas.idParam, body: schemas.update }),
    c.update,
  );
  r.delete('/:id', requirePermission(P.PRODUCT_DELETE), id, c.remove);
  return r;
}
