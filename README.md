# Arquitectura y Programación de Sistemas en Internet

Repositorio donde subo las prácticas de la asignatura **Arquitectura y Programación de Sistemas en Internet** (Nebrija): APIs con Node.js y TypeScript, MongoDB y GraphQL.

Cada carpeta es una práctica independiente, con su propio `package.json` y su propio README.

## Prácticas

| Carpeta | Descripción | Tecnologías |
| --- | --- | --- |
| [`Práctica2`](./Práctica2) | API REST de una biblioteca: libros, préstamos y estadísticas. Datos en memoria | Express |
| [`Práctica3`](./Práctica3) | API REST bancaria: clientes, cuentas, movimientos y transferencias | Express, MongoDB |
| [`Práctica4`](./Práctica4) | API GraphQL de un cine: películas, sesiones y reservas de butacas | Apollo Server, GraphQL, MongoDB |

## Tecnologías

- Node.js y TypeScript
- Express (API REST)
- Apollo Server (GraphQL)
- MongoDB (driver oficial `mongodb`)

## Cómo ejecutar una práctica

Entra en la carpeta de la práctica que quieras probar, instala las dependencias y arranca el servidor:

```bash
cd Práctica4
npm install
npm run dev
```

Las prácticas que usan MongoDB (3 y 4) necesitan una base de datos en marcha y un archivo `.env`. Cópialo desde el ejemplo:

```bash
cp .env.example .env
```

Los detalles de cada práctica (configuración, endpoints y ejemplos) están en el README de su carpeta.

## Autor

Hugo Fernández Álvarez · Nebrija
