export async function assertReviewedCrs(file, crs, tool) {
  const actual = await tool('gdalsrsinfo', ['-o', 'wkt', file]);
  const expected = await tool('gdalsrsinfo', ['-o', 'wkt', crs]);
  if (!actual.stdout?.trim() || !expected.stdout?.trim()) throw new Error('Missing source or reviewed CRS');
  if (actual.stdout.replace(/\s/g, '') === expected.stdout.replace(/\s/g, '')) return;
  const actualCode = (await tool('gdalsrsinfo', ['-o', 'epsg', file])).stdout?.trim();
  const expectedCode = (await tool('gdalsrsinfo', ['-o', 'epsg', crs])).stdout?.trim();
  // GDAL prints a confidence warning for every match below 100%; those fail this exact format.
  if (!/^EPSG:[1-9]\d*$/.test(actualCode ?? '') || actualCode !== expectedCode) throw new Error('Source CRS differs from reviewed record or identification is uncertain');
}
