// Applied only to upstream transcript/profile metadata readers, not executable lookup.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {checkSessionPath} from './path-policy';
export * from 'node:fs';
function guard(value:any){if(typeof value==='number')return;checkSessionPath(value instanceof URL?fileURLToPath(value):Buffer.isBuffer(value)?value.toString():value)}
export const readFileSync=(value:any,...args:any[])=>{guard(value);return (fs.readFileSync as any)(value,...args)};
export const openSync=(value:any,...args:any[])=>{guard(value);return (fs.openSync as any)(value,...args)};
export const readdirSync=(value:any,...args:any[])=>{guard(value);return (fs.readdirSync as any)(value,...args)};
export const opendirSync=(value:any,...args:any[])=>{guard(value);return (fs.opendirSync as any)(value,...args)};
export const statSync=(value:any,...args:any[])=>{guard(value);return (fs.statSync as any)(value,...args)};
export const lstatSync=(value:any,...args:any[])=>{guard(value);return (fs.lstatSync as any)(value,...args)};
export const createReadStream=(value:any,...args:any[])=>{guard(value);return (fs.createReadStream as any)(value,...args)};
export const existsSync=(value:any)=>{try{guard(value);return fs.existsSync(value)}catch{return false}};
