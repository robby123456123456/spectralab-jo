import { radiativeCatalogs, radiativeSource } from './jo-radiative.mjs';

export const fullModelCaution = '高能区可能接近 4fⁿ⁻¹5d 或电荷迁移态，组态混合会影响谱线能量和强度。表中只计算 4fⁿ 多重态内 ED、MD 跃迁。高混合能级的谱项代表占比最大的分量，请结合样品实测光谱归属。';

/** Decode one full/<lowercase chemical symbol>.json file. No network access here. */
export function decodeFullRadiativeCatalog(ion, data) {
  const reference = radiativeCatalogs[ion];
  if (!reference || data?.format !== 'jo-multiplets-v1' || data.ion !== ion
      || data.levels?.length !== data.total || data.total !== reference.totalMultiplets) {
    throw new Error('完整组态文件与所选离子不符。');
  }
  const levels = data.levels.map(([label, J, energyCm1, weight, rows], id) => {
    if (!Number.isFinite(energyCm1) || (id > 0 && energyCm1 <= data.levels[id - 1][2])
        || rows.length !== id || !Number.isFinite(J) || !Number.isFinite(weight)) {
      throw new Error('完整组态文件的能级记录不完整。');
    }
    const channels = rows.map((coefficients, to) => {
      if (coefficients.length !== 4 || coefficients.some(x => !Number.isFinite(x) || x < 0)) {
        throw new Error('完整组态文件的跃迁记录无效。');
      }
      const [u2, u4, u6, mdVac] = coefficients;
      return {to, u2, u4, u6, mdVac, lambdaNm: 1e7 / (energyCm1 - data.levels[to][2])};
    });
    return {id, label, J, energyCm1, weight, complete: true, channels};
  });
  return {...reference, source: radiativeSource.title, levels, rangeCm1: [0, levels.at(-1).energyCm1],
    fullConfiguration: true, caution: fullModelCaution};
}
