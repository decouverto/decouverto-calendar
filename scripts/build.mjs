// Builds the front-end files.
//   node scripts/build.mjs            minified files, for production
//   node scripts/build.mjs --watch    readable files, rebuilt and reloaded on each change
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import browserslist from 'browserslist';
import * as esbuild from 'esbuild';
import { browserslistToTargets, bundle } from 'lightningcss';

const require = createRequire(import.meta.url);
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const watch = process.argv.includes('--watch');

// public/javascripts/<name>/index.js -> public/javascripts/<name>/build.js
const bundles = ['index', 'event', 'admin'];
// public/stylesheets/<name>.css -> public/stylesheets/<name>.min.css
const stylesheets = ['index-styles', 'admin-styles'];

const cssTargets = browserslistToTargets(browserslist());

function bundleOptions(name) {
    return {
        entryPoints: [`public/javascripts/${name}/index.js`],
        outfile: `public/javascripts/${name}/build.js`,
        bundle: true,
        format: 'iife',
        target: 'es2017',
        minify: !watch,
        sourcemap: watch ? 'inline' : false,
        // Node.js globals that some dependencies read, and that browsers do not have
        define: { 'process.env.NODE_ENV': '"production"', global: 'window' },
        logLevel: 'warning'
    };
}

function buildCss(name) {
    const { code, warnings } = bundle({
        filename: `public/stylesheets/${name}.css`,
        minify: !watch,
        targets: cssTargets
    });
    for (const { message, loc } of warnings) console.warn(`${loc.filename}:${loc.line}: ${message}`);
    fs.writeFileSync(`public/stylesheets/${name}.min.css`, code);
}

async function build() {
    await Promise.all(bundles.map(name => esbuild.build(bundleOptions(name))));
    stylesheets.forEach(buildCss);
}

async function serve() {
    const browserSync = require('browser-sync').create();
    const inDocker = require('../lib/is-docker.js')();
    // File events do not always cross a Docker mount from a Windows or macOS host
    const watchOptions = { ignoreInitial: true, usePolling: inDocker, interval: 500 };

    const reload = {
        name: 'reload',
        setup(build) {
            let first = true;
            build.onEnd(({ errors }) => {
                if (!first && errors.length === 0) browserSync.reload();
                first = false;
            });
        }
    };
    for (const name of bundles) {
        const context = await esbuild.context({ ...bundleOptions(name), plugins: [reload] });
        await context.watch();
    }
    stylesheets.forEach(buildCss);

    browserSync.watch(stylesheets.map(name => `public/stylesheets/${name}.css`), watchOptions).on('change', file => {
        const name = path.basename(file, '.css');
        try {
            buildCss(name);
            browserSync.reload(`${name}.min.css`);
        } catch (err) {
            console.error(`${file}: ${err.message}`);
        }
    });
    browserSync.watch(['views/**/*.ejs', 'public/views/*.html'], watchOptions).on('change', () => browserSync.reload());

    browserSync.init({
        proxy: 'http://localhost:' + require('env-port')('8001'),
        // decouverto-website uses 3000 and 3001
        port: 3002,
        ui: { port: 3003 },
        open: inDocker ? false : 'local'
    });
}

await (watch ? serve() : build());
