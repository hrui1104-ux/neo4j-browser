/*
 * Copyright (c) 2026 "Neo4j,"
 * Neo4j Sweden AB
 *
 * This file is part of Neo4j Browser and is licensed under GPL-3.0-or-later.
 * It builds the isolated local POC entry point only; it does not replace the
 * normal Neo4j Browser build configuration.
 */
const path = require('path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const rules = require('./webpack-rules')
const helpers = require('./webpack-helpers')

const embedPath = path.join(__dirname, '../dist-embed')

module.exports = {
  mode: helpers.isProduction ? 'production' : 'development',
  node: { fs: 'empty' },
  entry: [path.resolve(__dirname, '../src/embed/index.tsx')],
  output: {
    filename: 'neo4j-browser-embed-[hash].js',
    chunkFilename: '[name]-[hash].bundle.js',
    publicPath: '',
    path: embedPath,
    globalObject: 'this'
  },
  plugins: [
    new webpack.DefinePlugin({
      'process.env': { NODE_ENV: JSON.stringify(helpers.nodeEnv) }
    }),
    new HtmlWebpackPlugin({
      template: path.resolve(__dirname, '../src/embed/index.html'),
      filename: 'index.html'
    })
  ],
  resolve: {
    symlinks: false,
    alias: {
      'react-dom': '@hot-loader/react-dom',
      'project-root': path.resolve(__dirname, '../'),
      services: path.resolve(helpers.sourcePath, 'shared/services'),
      'browser-services': path.resolve(helpers.browserPath, 'services'),
      shared: path.resolve(helpers.sourcePath, 'shared'),
      'browser-components': path.resolve(helpers.browserPath, 'components'),
      'browser-hooks': path.resolve(helpers.browserPath, 'hooks'),
      browser: path.resolve(helpers.browserPath),
      'browser-styles': path.resolve(helpers.browserPath, 'styles'),
      'neo4j-arc/graph-visualization$': path.resolve(
        helpers.sourcePath,
        'neo4j-arc/graph-visualization'
      ),
      'neo4j-arc/common$': path.resolve(helpers.sourcePath, 'neo4j-arc/common')
    },
    extensions: ['.tsx', '.ts', '.js']
  },
  module: { rules },
  devtool: helpers.isProduction ? false : 'eval-cheap-module-source-map',
  devServer: {
    host: '0.0.0.0',
    port: 8081,
    disableHostCheck: true,
    contentBase: embedPath
  }
}
