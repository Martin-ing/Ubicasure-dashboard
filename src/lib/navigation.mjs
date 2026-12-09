export const ROUTES = ['#/', '#/guatemala', '#/guatemala/capital'];
export function levelFromHash(hash) {
  const index = ROUTES.indexOf(hash);
  return index < 0 ? 0 : index;
}
export function canEnter(level, feature) {
  return level < 2 && feature.properties.id === (level === 0 ? '01' : '0101');
}
export const VIEW_META = [
  {
    eyebrow: 'VISTA NACIONAL', title: 'Guatemala', unit: 'departamentos',
    description: 'Selecciona el departamento de Guatemala para explorar sus municipios.',
    next: 'Departamento de Guatemala', nextDetail: 'Explora sus 17 municipios',
    breadcrumb: 'Guatemala', tag: 'País',
  },
  {
    eyebrow: 'VISTA DEPARTAMENTAL', title: 'Departamento de Guatemala', unit: 'municipios',
    description: 'Selecciona la capital para conocer la distribución de sus zonas.',
    next: 'Ciudad de Guatemala', nextDetail: 'Explora las zonas de la capital',
    breadcrumb: 'Departamento de Guatemala', tag: 'Departamento',
  },
  {
    eyebrow: 'VISTA MUNICIPAL', title: 'Ciudad de Guatemala', unit: 'zonas',
    description: 'Explora las zonas que conforman el municipio de Guatemala.',
    breadcrumb: 'Ciudad de Guatemala', tag: 'Municipio',
  },
];
