import {
  defaultLakeFilters,
  hasValidLakeSearch,
  minLakeSearchLength,
  normalizeLakeFilters,
  serializeLakeFilters,
  serializeStationFilters,
} from '../application/lakeFilters';

describe('filtros del catálogo de lagos', () => {
  it('normaliza texto, paginación y límite del contrato', () => {
    expect(
      normalizeLakeFilters({
        search: '  Villarrica  ',
        region: '  Araucanía ',
        page: -2,
        page_size: 500,
      }),
    ).toEqual({
      search: 'Villarrica',
      region: 'Araucanía',
      page: 1,
      page_size: 100,
    });
  });

  it('aplica valores predeterminados y omite filtros vacíos', () => {
    expect(
      normalizeLakeFilters({ search: ' ', region: '', status: '  ' }),
    ).toEqual({
      ...defaultLakeFilters,
      search: undefined,
      region: undefined,
    });
  });

  it('valida el mínimo de 3 caracteres exigido por la API para text', () => {
    expect(minLakeSearchLength).toBe(3);
    expect(hasValidLakeSearch(undefined)).toBe(true);
    expect(hasValidLakeSearch('   ')).toBe(true);
    expect(hasValidLakeSearch('La')).toBe(false);
    expect(hasValidLakeSearch('  ab  ')).toBe(false);
    expect(hasValidLakeSearch('Lag')).toBe(true);
    expect(hasValidLakeSearch('  Lag ')).toBe(true);
  });

  it('serializa todos los filtros con un orden estable', () => {
    expect(
      serializeLakeFilters({
        search: 'Lago Azul',
        region: 'Los Ríos',
        page: 2,
        page_size: 10,
      }),
    ).toBe('text=Lago+Azul&region=Los+R%C3%ADos&page=2&limit=10');

    expect(
      serializeLakeFilters(
        normalizeLakeFilters({
          search: 'Lago Azul',
          region: 'Los Ríos',
          status: ' active ',
          page: 1,
          page_size: 20,
        }),
      ),
    ).toBe('text=Lago+Azul&region=Los+R%C3%ADos&status=active&page=1&limit=20');
  });

  it('serializa el filtro de estado de estaciones con status_filter', () => {
    expect(serializeStationFilters()).toBe('');
    expect(serializeStationFilters({ status: '   ' })).toBe('');
    expect(serializeStationFilters({ status: ' inactive ' })).toBe(
      'status_filter=inactive',
    );
  });
});
