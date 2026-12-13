import axios from 'axios'
export const api = axios.create({baseURL:import.meta.env.VITE_API_BASE_URL||'http://localhost:8000',timeout:180000})
export type DocumentItem={filename:string;extension:string;size_bytes:number}
export async function fetchDocuments(){const {data}=await api.get<{items:DocumentItem[];total:number}>('/api/documents');return data}
export async function uploadDocuments(files:File[]){const form=new FormData();files.forEach(file=>form.append('files',file));const {data}=await api.post('/api/documents/upload',form);return data as {saved:{filename:string}[];errors:{filename:string;error:string}[]}}
export async function fetchContent(filename:string){const {data}=await api.get(`/api/documents/${encodeURIComponent(filename)}/content`);return data}
export async function deleteDocument(filename:string){return api.delete(`/api/documents/${encodeURIComponent(filename)}`)}
export async function preprocessDocument(filename:string,stemmer='sastrawi'){const {data}=await api.get(`/api/documents/${encodeURIComponent(filename)}/preprocess`,{params:{stemmer}});return data}
export async function searchDocuments(query:string){const {data}=await api.post('/api/search',{query});return data}
export async function fetchConfig(){const {data}=await api.get('/api/config');return data}
export async function fetchHealth(){const {data}=await api.get('/health');return data}
export type RetrievalMethod='vsm'|'bm25'|'lsi'
export type StemmerMethod='nazief'|'sastrawi'|'arifin'
export async function runMultiSearch(query:string,retrievalMethods:RetrievalMethod[],stemmers:StemmerMethod[]){const {data}=await api.post('/api/search',{query,retrieval_methods:retrievalMethods,stemmers});return data}
