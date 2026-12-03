import "dotenv/config";
import { Collection, MongoClient } from "mongodb";
import type { PeliculaT, ReservaT, SalaT, SesionT } from "../models/types";

const client = new MongoClient(process.env.MONGODB_URI!);

let peliculasCollection: Collection<PeliculaT>;
let salasCollection: Collection<SalaT>;
let sesionesCollection: Collection<SesionT>;
let reservasCollection: Collection<ReservaT>;

export const connectDB = async () => {
    await client.connect();

    const db = client.db("cine");

    peliculasCollection = db.collection<PeliculaT>("peliculas");
    salasCollection = db.collection<SalaT>("salas");
    sesionesCollection = db.collection<SesionT>("sesiones");
    reservasCollection = db.collection<ReservaT>("reservas");

    await peliculasCollection.createIndex({ titulo: 1 }, { unique: true });

    console.log("Conectado a MongoDB")
};

export const getPeliculasCollection = () => {
    return peliculasCollection
}

export const getSalasCollection = () => {
    return salasCollection
}

export const getSesionesCollection = () => {
    return sesionesCollection
}

export const getReservasCollection = () => {
    return reservasCollection
}
