import { api } from './api';
import { cachedCatalog } from './catalogCache';
import {
  createCatalogQueries,
  type CatalogGateway,
} from '../application/lakes/catalogQueries';
import { fetchLakes } from '../infrastructure/lakes/lakesApi';
import { listFieldLakes } from '../application/lakes/listFieldLakes';
import {
  fetchLakeDetail,
  fetchStations,
} from '../infrastructure/lakes/catalogApi';
export const catalogGateway: CatalogGateway = {
  list: (filters, signal) =>
    listFieldLakes(
      (page, abort) => fetchLakes(page, abort, api),
      filters,
      signal,
    ),
  detail: (id, signal) => fetchLakeDetail(id, signal, api),
  stations: (id, signal) => fetchStations(id, signal, api),
};
export const catalogQueries = createCatalogQueries(
  catalogGateway,
  (key, load, parse, signal) =>
    cachedCatalog(
      key[1] === 'list' ? ['field-catalog-v1', ...key] : key,
      load,
      parse,
      signal,
    ),
);
