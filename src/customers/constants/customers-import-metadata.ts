import { ImportFieldRule } from 'src/common/interfaces/column-metadata.interface';

export const CUSTOMERS_IMPORT_METADATA: ImportFieldRule[] = [
  { field: 'code', label: 'Código de cliente', required: true, description: 'Identificador único del cliente. Las filas con el mismo código pertenecen al mismo cliente', example: 'CLI-001', validValues: 'Texto, máx. 50 caracteres', validation: { type: 'text', maxLength: 50 } },
  { field: 'name', label: 'Nombre', required: false, description: 'Nombre del cliente. Requerido solo en la primera fila del cliente', example: 'Cliente Ejemplo', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'email', label: 'Correo electrónico', required: false, description: 'Correo del cliente. Requerido solo en la primera fila del cliente', example: 'contacto@example.com', validValues: 'Correo válido, máx. 255 caracteres', validation: { type: 'email', maxLength: 255 } },
  { field: 'phone', label: 'Teléfono', required: false, description: 'Teléfono de contacto del cliente', example: '5551234567', validValues: 'Texto, máx. 25 caracteres', validation: { type: 'text', maxLength: 25 } },
  { field: 'street', label: 'Calle', required: false, description: 'Calle del domicilio', example: 'Avenida Reforma', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'external_number', label: 'Número exterior', required: false, description: 'Número exterior del domicilio', example: '123', validValues: 'Texto, máx. 50 caracteres', validation: { type: 'text', maxLength: 50 } },
  { field: 'internal_number', label: 'Número interior', required: false, description: 'Número interior del domicilio', example: '12', validValues: 'Texto, máx. 50 caracteres', validation: { type: 'text', maxLength: 50 } },
  { field: 'neighborhood', label: 'Colonia', required: false, description: 'Colonia del domicilio', example: 'Juárez', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'district', label: 'Delegación/Municipio', required: false, description: 'Delegación o municipio del domicilio', example: 'Cuauhtémoc', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'city', label: 'Ciudad', required: false, description: 'Ciudad del domicilio', example: 'Ciudad de México', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'state', label: 'Estado', required: false, description: 'Estado del domicilio', example: 'Ciudad de México', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'country', label: 'País', required: false, description: 'País del domicilio', example: 'México', validValues: 'Texto, máx. 255 caracteres', validation: { type: 'text', maxLength: 255 } },
  { field: 'postal_code', label: 'Código postal', required: false, description: 'Código postal del domicilio', example: '06600', validValues: 'Texto, máx. 12 caracteres', validation: { type: 'text', maxLength: 12 } },
  { field: 'reference', label: 'Referencia', required: false, description: 'Referencias o indicaciones del domicilio', example: 'Acceso principal', validValues: 'Texto libre' },
  { field: 'latitude', label: 'Latitud', required: false, description: 'Coordenada de latitud del domicilio', example: '19.427', validValues: 'Número entre -90 y 90', validation: { type: 'number', min: -90, max: 90 } },
  { field: 'longitude', label: 'Longitud', required: false, description: 'Coordenada de longitud del domicilio', example: '-99.1677', validValues: 'Número entre -180 y 180', validation: { type: 'number', min: -180, max: 180 } },
  { field: 'is_primary', label: 'Dirección principal', required: false, description: 'Indica si esta dirección es la principal del cliente', example: 'true', validValues: 'true o false', validation: { type: 'boolean' } },
];
