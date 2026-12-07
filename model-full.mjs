import {radiativeCatalogs} from './jo-radiative.mjs';
import {decodeFullRadiativeCatalog} from './jo-radiative-full.mjs';
const cache=new Map();
export async function loadFullModel(key) {
  const ion=key.charAt(0).toUpperCase()+key.slice(1)+'3+';
  if(!Object.hasOwn(radiativeCatalogs,ion))throw Error('请选择有模型数据的离子。');
  if(cache.has(key))return cache.get(key);
  const pending=(async()=>{
    const response=await fetch(new URL('./full/'+key+'.json',import.meta.url));
    if(!response.ok)throw Error('完整组态数据未能载入，请重试。');
    return decodeFullRadiativeCatalog(ion,await response.json());
  })();
  cache.set(key,pending);
  try{return await pending;}catch(e){cache.delete(key);throw e;}
}
