// Share only the signed APK on a private LAN for a limited time.
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {createReadStream,statSync,writeFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
const file = new URL('./out/Sadaqa.apk',import.meta.url);
const size = statSync(file).size;
const lan = Object.values(networkInterfaces()).flat().find(x =>
  !x.internal && x.family==='IPv4' && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address));
if (!lan) throw new Error('No private LAN interface');
const path = '/'+randomBytes(16).toString('hex')+'/Sadaqa.apk';
const server=http.createServer((req,res)=>{
  const ip=req.socket.remoteAddress;
  const local=ip.split('.').every((v,i)=>
    (Number(v)&Number(lan.netmask.split('.')[i]))===(Number(lan.address.split('.')[i])&Number(lan.netmask.split('.')[i])));
  if(!local || req.url!==path || !['HEAD','GET'].includes(req.method)) return res.writeHead(404).end();
  const range=req.headers.range;
  const match=range?.match(/^bytes=(\d+)-(\d*)$/);
  const start=match?Number(match[1]):0;
  const end=match?.[2]?Math.min(Number(match[2]),size-1):size-1;
  if(start>end)return res.writeHead(416).end();
  res.writeHead(match?206:200,{
    'Content-Type':'application/vnd.android.package-archive',
    'Content-Disposition':'attachment; filename="Sadaqa.apk"',
    'Content-Length':end-start+1,'Accept-Ranges':'bytes',
    ...(match?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})
  });
  if(req.method==='HEAD')return res.end();
  const stream=createReadStream(file,{start,end});
  res.on('close',()=>stream.destroy());
  stream.on('error',()=>res.destroy()).pipe(res);
});
server.listen(0,lan.address,()=>{
  const link='http://'+lan.address+':'+server.address().port+path;
  writeFileSync(new URL('./out/link.txt',import.meta.url),link);
});
setTimeout(()=>server.close(),24*3600000);
