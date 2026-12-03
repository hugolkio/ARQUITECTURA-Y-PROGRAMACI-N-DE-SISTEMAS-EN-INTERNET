# Práctica4

API GraphQL (Apollo Server + MongoDB, TypeScript) para gestionar películas, salas, sesiones y reservas de butacas de un cine.

- Endpoint único, sin autenticación: `POST /graphql`
- Todos los precios son enteros en céntimos (8,50 € = `850`)
- Los `_id` de Mongo se exponen como `id: ID!`

## Requisitos

- Node.js 20 o superior y npm
- MongoDB 6 o superior (local o en Docker)

## Configuración del .env

Copia el ejemplo y ajusta los valores:

```bash
cp .env.example .env
```

| Variable      | Descripción                            | Ejemplo                     |
| ------------- | -------------------------------------- | --------------------------- |
| `MONGODB_URI` | Cadena de conexión de MongoDB          | `mongodb://localhost:27017` |
| `PORT`        | Puerto del servidor (por defecto 3000) | `3000`                      |

El `.env` no se sube al repositorio (está en `.gitignore`). La base de datos usada se llama `cine` y se crea automáticamente.

## Levantar MongoDB

Con Docker:

```bash
docker run -d -p 27017:27017 --name mongo mongo:7
```

O arrancando un `mongod` instalado en local. Para parar y reanudar el contenedor:

```bash
docker stop mongo
docker start mongo
```

## Instalar dependencias

```bash
npm install
```

## Arrancar el servidor

Modo desarrollo (recarga automática al guardar):

```bash
npm run dev
```

Modo normal:

```bash
npm start
```

Comprobar que el código TypeScript compila sin errores:

```bash
npm run typecheck
```

El servidor queda disponible en `http://localhost:3000/graphql` (o el puerto que hayas puesto en `PORT`). Al abrir esa URL en el navegador se muestra Apollo Sandbox para probar las operaciones.

## Estructura del proyecto

```
src/
├── index.ts           # Arranque de Apollo Server
├── config/db.ts       # Conexión a MongoDB, colecciones e índice único de películas
├── models/types.ts    # Tipos TypeScript de los documentos
├── schema/index.ts    # Definición del esquema GraphQL
└── resolvers/index.ts # Queries, mutations y resolvers de campo
```

## Códigos de error

Los errores se devuelven con `extensions.code`:

| Código                  | Cuándo                                                                 |
| ----------------------- | ---------------------------------------------------------------------- |
| `BAD_USER_INPUT`        | Datos inválidos, textos vacíos, id mal formado, butaca inexistente     |
| `NOT_FOUND`             | Película, sala o sesión inexistente                                    |
| `CONFLICT`              | Título duplicado, solape de sesiones, butaca ocupada, límites, estados |
| `INTERNAL_SERVER_ERROR` | Error inesperado                                                       |

## Ejemplos

Crear una película y una sala:

```graphql
mutation {
  crearPelicula(titulo: "Dune: Parte Dos", duracionMin: 166, edadMinima: 12, genero: "ciencia-ficcion") {
    id titulo
  }
}
```

```graphql
mutation {
  crearSala(nombre: "Sala 1", filas: 10, butacasPorFila: 12) {
    id aforo
  }
}
```

Crear una sesión (fecha futura en ISO 8601, precio en céntimos):

```graphql
mutation {
  crearSesion(peliculaId: "<id>", salaId: "<id>", inicio: "2026-12-20T18:00:00.000Z", precio: 850) {
    id inicio fin estado butacasLibres
  }
}
```

Reservar butacas:

```graphql
mutation {
  reservar(sesionId: "<id>", cliente: "Ana@Correo.com",
           butacas: [{ fila: 5, numero: 7 }, { fila: 5, numero: 8 }]) {
    id importe estado
    sesion { pelicula { titulo } butacasLibres }
  }
}
```

Listar sesiones con filtros y paginación:

```graphql
query {
  sesiones(peliculaId: "<id>", desde: "2026-12-01T00:00:00.000Z", pagina: 1, limite: 10) {
    datos { id inicio precio }
    pagina limite totalElementos totalPaginas
  }
}
```

## Reglas de negocio principales

- `fin = inicio + duración de la película + 15 min` de limpieza.
- Una sala no puede tener dos sesiones solapadas ni crearse sesiones en el pasado.
- Reservas: de 1 a 6 butacas, sin repetidas y dentro del rango de la sala; todo o nada; máximo 10 butacas por cliente y sesión.
- `importe = precio × nº de butacas`; con 4 o más butacas, 10 % de descuento redondeado hacia abajo al céntimo.
- Una reserva solo se cancela hasta 1 hora antes del inicio. Al cancelar una sesión se cancelan todas sus reservas.
- Listado de sesiones: ordenado por `inicio` ascendente, `limite` por defecto 10 y máximo 50.
- Los textos obligatorios (`titulo`, `genero`, `nombre`) no pueden estar vacíos ni contener solo espacios.
