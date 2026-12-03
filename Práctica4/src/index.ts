import "dotenv/config";
import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { typeDefs } from "./schema";
import { resolvers } from "./resolvers";
import { connectDB } from "./config/db";

const server = new ApolloServer({
    typeDefs,
    resolvers
});

const startServer = async () => {

    await connectDB();

    const { url } = await startStandaloneServer(server, {
        listen: { port: Number(process.env.PORT) || 3000 }
    });

    console.log(`Servidor GraphQL listo en ${url}`);

};

startServer();
