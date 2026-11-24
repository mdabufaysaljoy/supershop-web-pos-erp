import { sendCreated, sendData, sendNoContent } from '../../core/http.js';
import { requestLanguage } from '../i18n/index.js';
import * as service from './product.service.js';

export const list = async (req, res) => {
  const { items, meta } = await service.listProducts(req.valid.query);
  sendData(res, items, { meta });
};
export const get = async (req, res) =>
  sendData(res, await service.getProduct(req.access, req.valid.params.id));
export const create = async (req, res) =>
  sendCreated(res, await service.createProduct(req.access, req.valid.body));
export const update = async (req, res) =>
  sendData(res, await service.updateProduct(req.access, req.valid.params.id, req.valid.body));
export const remove = async (req, res) => {
  await service.deleteProduct(req.access, req.valid.params.id);
  sendNoContent(res);
};
export const bulkRemove = async (req, res) =>
  sendData(res, await service.deleteProducts(req.access, req.valid.body.ids));
export const publicGet = async (req, res) => {
  const lang = requestLanguage(req, req.valid.query.lang);
  res.set('Cache-Control', 'public, max-age=60');
  res.set('Vary', 'Accept-Language, Cookie');
  res.set('Content-Language', lang);
  sendData(res, await service.getPublicProduct(req.valid.params.slug, lang), { meta: { lang } });
};
export const generateBarcodes = async (req, res) =>
  sendCreated(res, { codes: await service.generateBarcodes(req.valid.body.count) });
export const lookup = async (req, res) =>
  sendData(res, await service.lookupByCode(req.access, req.valid.query.code));
export const variants = async (req, res) =>
  sendData(res, await service.searchVariants(req.access, req.valid.query));
export const sitemap = async (req, res) => {
  res.set('Cache-Control', 'public, max-age=600');
  sendData(res, await service.listPublicSlugs(req.valid.query.page), {
    meta: { page: req.valid.query.page, limit: service.SITEMAP_PAGE_SIZE },
  });
};
