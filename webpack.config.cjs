const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');

module.exports = (env) => {
  const target = env.target || 'chrome'; // chrome, firefox, safari
  const isProduction = env.production || false;

  return {
    mode: isProduction ? 'production' : 'development',
    devtool: isProduction ? false : 'inline-source-map',

    entry: {
      'background/service-worker': './src/background/service-worker.ts',
      'content/content-script': './src/content/content-script.ts',
      'sidebar/sidebar': './src/sidebar/Sidebar.tsx',
      'options/options': './src/options/Options.tsx',
    },

    output: {
      path: path.resolve(__dirname, `dist/${target}`),
      filename: '[name].js',
      clean: true,
    },

    resolve: {
      extensions: ['.ts', '.tsx', '.js', '.jsx'],
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },

    module: {
      rules: [
        {
          test: /\.tsx?$/,
          use: 'ts-loader',
          exclude: /node_modules/,
        },
        {
          test: /\.css$/,
          use: ['style-loader', 'css-loader'],
        },
      ],
    },

    plugins: [
      // Copy manifest (with target-specific modifications if needed)
      new CopyWebpackPlugin({
        patterns: [
          {
            from: 'manifest.json',
            to: 'manifest.json',
            transform(content) {
              const manifest = JSON.parse(content.toString());

              // Firefox-specific modifications
              if (target === 'firefox') {
                manifest.browser_specific_settings = {
                  gecko: {
                    id: 'netsuite-assistant@example.com',
                  },
                };
              }

              return JSON.stringify(manifest, null, 2);
            },
          },
          // Copy data files
          {
            from: 'dist/data',
            to: 'data',
            noErrorOnMissing: true,
          },
          // Copy icons (placeholder - will need to create these)
          {
            from: 'icons',
            to: 'icons',
            noErrorOnMissing: true,
          },
        ],
      }),

      // Generate HTML for sidebar
      new HtmlWebpackPlugin({
        template: './src/sidebar/sidebar.html',
        filename: 'sidebar/sidebar.html',
        chunks: ['sidebar/sidebar'],
        inject: 'body',
      }),

      // Generate HTML for options page
      new HtmlWebpackPlugin({
        template: './src/options/options.html',
        filename: 'options/options.html',
        chunks: ['options/options'],
        inject: 'body',
      }),
    ],

    optimization: {
      minimize: isProduction,
      minimizer: [
        new TerserPlugin({
          terserOptions: {
            compress: {
              drop_console: isProduction,
            },
          },
        }),
      ],
    },

    // Prevent bundling of chrome APIs
    externals: {
      chrome: 'chrome',
    },
  };
};
