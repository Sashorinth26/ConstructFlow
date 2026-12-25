// Database border (T-S05, D66). Owner: M1.
// Code in server/src/modules/ reads and writes only through its own models. These
// side roads are forbidden there, also for the module's own collections.
import { staticString } from './static-string.js';

const MODULE_FILE = /\/server\/src\/modules\//;
const MODEL_FILE = /\/server\/src\/modules\/[^/]+\/models\//;

// Aggregation stages that read or write another collection.
const STAGES = ['$lookup', '$unionWith', '$graphLookup', '$merge', '$out'];
// The same stages written as methods, for example aggregate().lookup().
const STAGE_METHODS = ['lookup', 'unionWith', 'graphLookup'];
// Ways to reach the database driver under Mongoose.
const DRIVER_NAMES = ['db', 'collection', 'collections', 'useDb', 'getClient'];

// The name after a dot or inside brackets, or the name of an object key.
function nameOf(node, key) {
  if (!node.computed && key.type === 'Identifier') return key.name;
  return staticString(key);
}

function isEmpty(node) {
  return (
    !node ||
    node.type === 'SpreadElement' ||
    (node.type === 'Literal' && node.value === null) ||
    (node.type === 'Identifier' && node.name === 'undefined')
  );
}

export default {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      populate: 'populate reads another collection. Ask its record service instead (D66).',
      stage: "'{{name}}' reaches another collection. It is not allowed in a module (D66).",
      modelByName:
        'Do not get a model by name. Import your own model. Only models/ defines models (D66).',
      driver: "'{{name}}' goes around the models to the database driver (D66).",
      collectionName: 'Do not give model() a third argument, a collection name (D66).',
    },
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/').toLowerCase();
    if (!MODULE_FILE.test(file)) return {};

    const mongooseNames = new Set(); // import mongoose from 'mongoose'
    const modelFunctions = new Set(); // import { model } from 'mongoose'

    const report = (node, messageId, name) =>
      context.report({ node, messageId, data: { name } });

    function checkPackage(node, source) {
      const specifier = staticString(source);
      if (specifier === 'mongodb' || specifier?.startsWith('mongodb/')) {
        report(node, 'driver', specifier);
      }
    }

    // A call that gives back a model. Allowed only as a definition in models/.
    function checkModelCall(node) {
      const [, schema, collectionName] = node.arguments;
      if (!MODEL_FILE.test(file) || isEmpty(schema)) report(node, 'modelByName');
      else if (collectionName) report(node, 'collectionName');
    }

    function checkName(node, name) {
      if (name === 'populate') report(node, 'populate');
      else if (name === 'models') report(node, 'modelByName');
      else if (DRIVER_NAMES.includes(name)) report(node, 'driver', name);
    }

    return {
      ImportDeclaration(node) {
        checkPackage(node, node.source);
        if (node.source.value !== 'mongoose') return;
        for (const specifier of node.specifiers) {
          const imported = specifier.imported?.name ?? specifier.imported?.value;
          if (imported === 'model') modelFunctions.add(specifier.local.name);
          else if (imported === 'models') report(specifier, 'modelByName');
          else if (!imported || imported === 'default') mongooseNames.add(specifier.local.name);
        }
      },
      ImportExpression: (node) => checkPackage(node, node.source),
      CallExpression(node) {
        const { callee } = node;
        if (callee.type === 'Identifier') {
          if (callee.name === 'require') checkPackage(node, node.arguments[0]);
          if (modelFunctions.has(callee.name)) checkModelCall(node);
          return;
        }
        if (callee.type !== 'MemberExpression') return;
        const name = nameOf(callee, callee.property);
        if (name === 'model') checkModelCall(node);
        if (STAGE_METHODS.includes(name)) report(node, 'stage', name);
      },
      MemberExpression(node) {
        const name = nameOf(node, node.property);
        if (STAGES.includes(name)) report(node, 'stage', name);
        else checkName(node, name);
      },
      // { $lookup: ... } in a pipeline, and { populate: ... } as a query option.
      'ObjectExpression > Property'(node) {
        const name = nameOf(node, node.key);
        if (STAGES.includes(name)) report(node, 'stage', name);
        if (name === 'populate') report(node, 'populate');
      },
      // const { db } = mongoose.connection;
      'ObjectPattern > Property'(node) {
        const name = nameOf(node, node.key);
        checkName(node, name);
        const from = node.parent.parent;
        if (name === 'model' && mongooseNames.has(from.init?.name)) {
          modelFunctions.add(node.value.name);
        }
      },
    };
  },
};
