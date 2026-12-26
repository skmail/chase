const GAPS = {
  '/world-objects/maths/objects.ts': ['getObjectsByProperty', 'Object3D.prototype.getObjectsByProperty = function (name, value) { const found = []; this.traverse((one) => { if (one[name] === value) found.push(one); }); return found; };'],
  '/world-objects/maths/turns.ts': ['conjugate', 'Quaternion.prototype.conjugate = function () { return this.set(-this.x, -this.y, -this.z, this.w); };'],
};

/** The heron 1.0.0 of the library asks for functions that its own maths does not have, so its worker stops. Reported to the library; remove this and library-gaps.d.ts when they are there. */
export const missingInLibrary = () => ({
  name: 'missing-in-library',
  transform(code, id) {
    const gap = Object.entries(GAPS).find(([file]) => id.includes(file))?.[1];
    return gap && !code.includes(gap[0]) ? `${code}\n${gap[1]}\n` : null;
  },
});
