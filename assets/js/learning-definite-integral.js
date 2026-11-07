(async () => {
  const root = document.querySelector('[data-definite-integral]');
  if (!root) return;
  try {
    const [{ typesetMath }, { initializeDefiniteIntegral }] = await Promise.all([
      import('./lib/math-typesetting.mjs'), import('./lib/learning-definite-integral.mjs'),
    ]);
    await typesetMath(root);
    if (root.isConnected) initializeDefiniteIntegral(root, globalThis.MathJax);
  } catch {
    // The initial shaded regions and signed totals remain available for reading.
  }
})();
