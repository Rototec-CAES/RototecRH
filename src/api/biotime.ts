import { rrhhApi, USE_MOCK } from './client'
import type { BiotimeItem } from '@/types'

// Biotime devuelve el array crudo (departamentos: dept_name; áreas: area_name).
const mapBio = (r: Record<string, unknown>): BiotimeItem => ({
  id: Number(r.id ?? r.Id),
  nombre: String(r.dept_name ?? r.area_name ?? r.position_name ?? r.name ?? r.nombre ?? ''),
})

/** Resultado de crear un catálogo en BioTime: `existente` = ya había uno con ese nombre (no se duplicó). */
export interface CatalogoBiotimeCreado {
  id: number
  nombre: string
  existente: boolean
}

const realApi = {
  async departamentos(): Promise<BiotimeItem[]> {
    const { data } = await rrhhApi.get<Record<string, unknown>[]>('/biotime/departamentos')
    return data.map(mapBio)
  },
  async posiciones(): Promise<BiotimeItem[]> {
    const { data } = await rrhhApi.get<Record<string, unknown>[]>('/biotime/posiciones')
    return data.map(mapBio)
  },
  async ubicaciones(): Promise<BiotimeItem[]> {
    const { data } = await rrhhApi.get<Record<string, unknown>[]>('/biotime/ubicaciones')
    return data.map(mapBio)
  },
  async crearDepartamento(nombre: string): Promise<CatalogoBiotimeCreado> {
    const { data } = await rrhhApi.post<CatalogoBiotimeCreado>('/biotime/departamentos', { nombre })
    return data
  },
  async crearPosicion(nombre: string): Promise<CatalogoBiotimeCreado> {
    const { data } = await rrhhApi.post<CatalogoBiotimeCreado>('/biotime/posiciones', { nombre })
    return data
  },
}

const mockApi: typeof realApi = {
  async departamentos() {
    return [
      { id: 1, nombre: 'PRODUCCION' },
      { id: 2, nombre: 'ADMIN' },
    ]
  },
  async posiciones() {
    return [
      { id: 7, nombre: 'Operario de Maquina' },
      { id: 8, nombre: 'Jefe de producción' },
    ]
  },
  async ubicaciones() {
    return [
      { id: 1, nombre: 'PLANTA EL SALVADOR' },
      { id: 2, nombre: 'CEDIS' },
    ]
  },
  async crearDepartamento(nombre) {
    return { id: Date.now(), nombre, existente: false }
  },
  async crearPosicion(nombre) {
    return { id: Date.now(), nombre, existente: false }
  },
}

export const biotimeApi = USE_MOCK ? mockApi : realApi
