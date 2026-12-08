export { WebGLRenderer, Scene, PerspectiveCamera, PlaneGeometry, BufferGeometry, BufferAttribute, ShaderMaterial, PointsMaterial, Points, Line, Mesh, Vector3, CatmullRomCurve3, AdditiveBlending } from 'three';
// Build: npx esbuild webflow/three-slim.mjs --bundle --minify --format=iife --global-name=THREE --legal-comments=none --outfile=site/three-slim.min.js
// (three@0.149.0). Only the classes site/ascent.js uses: 426 KB instead of 608 KB, less to parse on the first visit.
