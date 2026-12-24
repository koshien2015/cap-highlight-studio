import { createContext, useContext } from "react";
import { httpClient, type Client } from "./client";

const ClientContext = createContext<Client>(httpClient);
export const ClientProvider = ClientContext.Provider;
export const useClient = (): Client => useContext(ClientContext);
