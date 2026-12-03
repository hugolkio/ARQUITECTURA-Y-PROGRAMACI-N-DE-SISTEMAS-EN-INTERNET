import { GraphQLError } from "graphql";
import { ObjectId, type Filter } from "mongodb";
import {
    getPeliculasCollection,
    getReservasCollection,
    getSalasCollection,
    getSesionesCollection
} from "../config/db";
import type { ButacaT, PeliculaT, ReservaT, SalaT, SesionT } from "../models/types";

const error = (code: string, message: string) => new GraphQLError(message, { extensions: { code } });

const toId = (id: string) => {
    if (!ObjectId.isValid(id)) throw error("BAD_USER_INPUT", `El id ${id} no es válido`);
    return new ObjectId(id);
};

const textoObligatorio = (valor: string, campo: string) => {
    const limpio = valor.trim();
    if (limpio === "") throw error("BAD_USER_INPUT", `${campo} no puede estar vacío`);
    return limpio;
};

const calcularFin = (inicio: Date, duracionMin: number) => {
    return new Date(inicio.getTime() + (duracionMin + 15) * 60000);
};

const nombreButaca = (b: ButacaT) => `F${b.fila}-${b.numero}`;

const esEmail = (texto: string) => {
    const partes = texto.split("@");
    const dominio = partes[1] ?? "";
    return partes.length === 2
        && partes[0] !== ""
        && !texto.includes(" ")
        && dominio.includes(".")
        && !dominio.startsWith(".")
        && !dominio.endsWith(".");
};

const getButacasOcupadas = async (sesionId: ObjectId) => {
    const reservas = await getReservasCollection().find({ sesionId, estado: "confirmada" }).toArray();
    return reservas.flatMap(r => r.butacas);
};

export const resolvers = {
    Query: {
        peliculas: async (_: unknown, args: { genero?: string }) => {
            const collection = getPeliculasCollection();
            return await collection.find(args.genero ? { genero: args.genero } : {}).toArray();
        },
        pelicula: async (_: unknown, args: { id: string }) => {
            return await getPeliculasCollection().findOne({ _id: toId(args.id) });
        },
        sesiones: async (_: unknown, args: { peliculaId?: string, desde?: string, hasta?: string, pagina?: number, limite?: number }) => {
            const collection = getSesionesCollection();
            const filtro: Filter<SesionT> = {};

            if (args.peliculaId) filtro.peliculaId = toId(args.peliculaId);
            if (args.desde) filtro.inicio = { $gte: new Date(args.desde) };
            if (args.hasta) filtro.inicio = { ...filtro.inicio, $lte: new Date(args.hasta) };

            const pagina = args.pagina ?? 1;
            const limite = Math.min(args.limite ?? 10, 50);

            const totalElementos = await collection.countDocuments(filtro);
            const datos = await collection
                .find(filtro)
                .sort({ inicio: 1 })
                .skip((pagina - 1) * limite)
                .limit(limite)
                .toArray();

            return {
                datos,
                pagina,
                limite,
                totalElementos,
                totalPaginas: Math.ceil(totalElementos / limite)
            };
        },
        sesion: async (_: unknown, args: { id: string }) => {
            return await getSesionesCollection().findOne({ _id: toId(args.id) });
        },
        reservasCliente: async (_: unknown, args: { cliente: string }) => {
            return await getReservasCollection().find({ cliente: args.cliente.toLowerCase() }).toArray();
        }
    },
    Mutation: {
        crearPelicula: async (_: unknown, args: PeliculaT) => {
            const collection = getPeliculasCollection();

            const titulo = textoObligatorio(args.titulo, "titulo");
            const genero = textoObligatorio(args.genero, "genero");

            if (args.duracionMin <= 0) throw error("BAD_USER_INPUT", "duracionMin debe ser mayor que 0");
            if (![0, 7, 12, 16, 18].includes(args.edadMinima)) {
                throw error("BAD_USER_INPUT", "edadMinima debe ser 0, 7, 12, 16 o 18");
            }

            const nuevaPeli: PeliculaT = {
                titulo,
                duracionMin: args.duracionMin,
                edadMinima: args.edadMinima,
                genero
            };

            try {
                const insertada = await collection.insertOne(nuevaPeli);
                return await collection.findOne({ _id: insertada.insertedId });
            } catch (e: any) {
                if (e.code === 11000) throw error("CONFLICT", `Ya existe la película ${titulo}`);
                throw e;
            }
        },
        crearSala: async (_: unknown, args: SalaT) => {
            const collection = getSalasCollection();

            const nombre = textoObligatorio(args.nombre, "nombre");

            if (args.filas <= 0) throw error("BAD_USER_INPUT", "filas debe ser mayor que 0");
            if (args.butacasPorFila <= 0) throw error("BAD_USER_INPUT", "butacasPorFila debe ser mayor que 0");

            const insertada = await collection.insertOne({
                nombre,
                filas: args.filas,
                butacasPorFila: args.butacasPorFila
            });
            return await collection.findOne({ _id: insertada.insertedId });
        },
        crearSesion: async (_: unknown, args: { peliculaId: string, salaId: string, inicio: string, precio: number }) => {
            const collection = getSesionesCollection();

            const peliculaId = toId(args.peliculaId);
            const salaId = toId(args.salaId);
            const inicio = new Date(args.inicio);

            if (isNaN(inicio.getTime())) throw error("BAD_USER_INPUT", "inicio no es una fecha válida");
            if (inicio.getTime() < Date.now()) throw error("BAD_USER_INPUT", "No se puede crear una sesión en el pasado");
            if (args.precio <= 0) throw error("BAD_USER_INPUT", "precio debe ser mayor que 0");

            const pelicula = await getPeliculasCollection().findOne({ _id: peliculaId });
            if (!pelicula) throw error("NOT_FOUND", "La película no existe");

            const sala = await getSalasCollection().findOne({ _id: salaId });
            if (!sala) throw error("NOT_FOUND", "La sala no existe");

            const fin = calcularFin(inicio, pelicula.duracionMin);

            const sesionesSala = await collection.find({ salaId, estado: "programada" }).toArray();
            for (const otra of sesionesSala) {
                const peliOtra = await getPeliculasCollection().findOne({ _id: otra.peliculaId });
                const finOtra = calcularFin(otra.inicio, peliOtra!.duracionMin);
                if (inicio < finOtra && fin > otra.inicio) {
                    throw error("CONFLICT", `La sala se solapa con la sesión ${otra._id}`);
                }
            }

            const insertada = await collection.insertOne({
                peliculaId,
                salaId,
                inicio,
                precio: args.precio,
                estado: "programada"
            });
            return await collection.findOne({ _id: insertada.insertedId });
        },
        cancelarSesion: async (_: unknown, args: { id: string }) => {
            const collection = getSesionesCollection();
            const id = toId(args.id);

            const sesion = await collection.findOne({ _id: id });
            if (!sesion) throw error("NOT_FOUND", "La sesión no existe");
            if (sesion.estado === "cancelada") throw error("CONFLICT", "La sesión ya está cancelada");

            await getReservasCollection().updateMany(
                { sesionId: id },
                { $set: { estado: "cancelada" } }
            );

            return await collection.findOneAndUpdate(
                { _id: id },
                { $set: { estado: "cancelada" } },
                { returnDocument: "after" }
            );
        },
        reservar: async (_: unknown, args: { sesionId: string, cliente: string, butacas: ButacaT[] }) => {
            const collection = getReservasCollection();

            const sesionId = toId(args.sesionId);
            const cliente = args.cliente.toLowerCase();
            const butacas = args.butacas;

            if (!esEmail(cliente)) throw error("BAD_USER_INPUT", "El cliente no es un email válido");
            if (butacas.length < 1 || butacas.length > 6) {
                throw error("BAD_USER_INPUT", "Una reserva debe tener entre 1 y 6 butacas");
            }
            if (new Set(butacas.map(nombreButaca)).size !== butacas.length) {
                throw error("BAD_USER_INPUT", "Hay butacas repetidas");
            }

            const sesion = await getSesionesCollection().findOne({ _id: sesionId });
            if (!sesion) throw error("NOT_FOUND", "La sesión no existe");

            const sala = await getSalasCollection().findOne({ _id: sesion.salaId });

            for (const b of butacas) {
                if (b.fila < 1 || b.fila > sala!.filas || b.numero < 1 || b.numero > sala!.butacasPorFila) {
                    throw error("BAD_USER_INPUT", `La butaca ${nombreButaca(b)} no existe en la sala`);
                }
            }

            if (sesion.estado === "cancelada") throw error("CONFLICT", "La sesión está cancelada");
            if (sesion.inicio.getTime() <= Date.now()) throw error("CONFLICT", "La sesión ya ha empezado");

            const reservasSesion = await collection.find({ sesionId, estado: "confirmada" }).toArray();

            const ocupadas = reservasSesion.flatMap(r => r.butacas).map(nombreButaca);
            const yaOcupadas = butacas.map(nombreButaca).filter(n => ocupadas.includes(n));
            if (yaOcupadas.length === 1) throw error("CONFLICT", `La butaca ${yaOcupadas[0]} ya está ocupada`);
            if (yaOcupadas.length > 1) {
                throw error("CONFLICT", `Las butacas ${yaOcupadas.slice(0, -1).join(", ")} y ${yaOcupadas[yaOcupadas.length - 1]} ya están ocupadas`);
            }

            const butacasCliente = reservasSesion
                .filter(r => r.cliente === cliente)
                .reduce((total, r) => total + r.butacas.length, 0);
            if (butacasCliente + butacas.length > 10) {
                throw error("CONFLICT", "Un cliente no puede tener más de 10 butacas en la misma sesión");
            }

            let importe = sesion.precio * butacas.length;
            if (butacas.length >= 4) {
                const conDescuento = importe * 9;
                importe = (conDescuento - conDescuento % 10) / 10;
            }

            const nuevaReserva: ReservaT = {
                sesionId,
                cliente,
                butacas: butacas.map(b => ({ fila: b.fila, numero: b.numero })),
                importe,
                estado: "confirmada",
                creadaEn: new Date()
            };

            const insertada = await collection.insertOne(nuevaReserva);
            return await collection.findOne({ _id: insertada.insertedId });
        },
        cancelarReserva: async (_: unknown, args: { id: string }) => {
            const collection = getReservasCollection();
            const id = toId(args.id);

            const reserva = await collection.findOne({ _id: id });
            if (!reserva) throw error("NOT_FOUND", "La reserva no existe");
            if (reserva.estado === "cancelada") throw error("CONFLICT", "La reserva ya está cancelada");

            const sesion = await getSesionesCollection().findOne({ _id: reserva.sesionId });
            if (sesion!.inicio.getTime() - Date.now() < 60 * 60000) {
                throw error("CONFLICT", "Solo se puede cancelar hasta 1 hora antes del inicio");
            }

            return await collection.findOneAndUpdate(
                { _id: id },
                { $set: { estado: "cancelada" } },
                { returnDocument: "after" }
            );
        }
    },
    Pelicula: {
        id: (parent: PeliculaT) => parent._id,
        sesiones: async (parent: PeliculaT) => {
            return await getSesionesCollection().find({ peliculaId: parent._id! }).toArray();
        }
    },
    Sala: {
        id: (parent: SalaT) => parent._id,
        aforo: (parent: SalaT) => parent.filas * parent.butacasPorFila
    },
    Sesion: {
        id: (parent: SesionT) => parent._id,
        pelicula: async (parent: SesionT) => {
            return await getPeliculasCollection().findOne({ _id: parent.peliculaId });
        },
        sala: async (parent: SesionT) => {
            return await getSalasCollection().findOne({ _id: parent.salaId });
        },
        inicio: (parent: SesionT) => parent.inicio.toISOString(),
        fin: async (parent: SesionT) => {
            const pelicula = await getPeliculasCollection().findOne({ _id: parent.peliculaId });
            return calcularFin(parent.inicio, pelicula!.duracionMin).toISOString();
        },
        butacasLibres: async (parent: SesionT) => {
            const sala = await getSalasCollection().findOne({ _id: parent.salaId });
            const ocupadas = await getButacasOcupadas(parent._id!);
            return sala!.filas * sala!.butacasPorFila - ocupadas.length;
        },
        ocupadas: async (parent: SesionT) => {
            return await getButacasOcupadas(parent._id!);
        }
    },
    Reserva: {
        id: (parent: ReservaT) => parent._id,
        sesion: async (parent: ReservaT) => {
            return await getSesionesCollection().findOne({ _id: parent.sesionId });
        },
        creadaEn: (parent: ReservaT) => parent.creadaEn.toISOString()
    }
};
