import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {checkSessionPath} from './path-policy';
export * from 'node:fs/promises';
function guard(value:any){checkSessionPath(value instanceof URL?fileURLToPath(value):Buffer.isBuffer(value)?value.toString():value)}
export const readFile=async(value:any,...args:any[])=>{guard(value);return (fs.readFile as any)(value,...args)};
export const open=async(value:any,...args:any[])=>{guard(value);return (fs.open as any)(value,...args)};
export const readdir=async(value:any,...args:any[])=>{guard(value);return (fs.readdir as any)(value,...args)};
export const opendir=async(value:any,...args:any[])=>{guard(value);return (fs.opendir as any)(value,...args)};
export const stat=async(value:any,...args:any[])=>{guard(value);return (fs.stat as any)(value,...args)};
export const lstat=async(value:any,...args:any[])=>{guard(value);return (fs.lstat as any)(value,...args)};
