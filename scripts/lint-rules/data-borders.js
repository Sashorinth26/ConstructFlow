// Database border (T-S05, D66). Owner: M1.
// Code in server/src/modules/ reads and writes only through its own models. These
// side roads are forbidden there, also for the module's own collections.
// Every model also names its collection, and it must be one of its module's (F037).
import { COLLECTIONS } from './collections.js';
import { staticString } from './static-string.js';

const MODULE_FILE = /\/server\/src\/modules\//;
const MODEL_FILE = /\/server\/src\/modules\/[^/]+\/models\//;
const MODULE_NAME = /\/server\/src\/modules\/([^/]+)\//;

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

// "new Schema(...)" or "new mongoose.Schema(...)".
const isNewSchema = (node) =>
  node?.type === 'NewExpression' &&
  (node.callee.name === 'Schema' || node.callee.property?.name === 'Schema');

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
      noCollection:
        "Name the collection where the schema is made, in this file: new Schema(fields, { collection: '...' }) (F037).",
      otherCollection:
        "The {{module}} module does not own this collection. Its own are listed in scripts/lint-rules/collections.js (F037).",
    },
  },
  create(context) {
    const file = context.filename.replaceAll('\\', '/').toLowerCase();
    if (!MODULE_FILE.test(file)) return {};

    const moduleName = MODULE_NAME.exec(file)?.[1];
    const owned = Object.hasOwn(COLLECTIONS, moduleName) ? COLLECTIONS[moduleName] : [];
    const mongooseNames = new Set(); // import mongoose from 'mongoose'
    const modelFunctions = new Set(); // import { model } from 'mongoose'

    const report = (node, messageId, name) =>
      context.report({ node, messageId, data: { name, module: moduleName } });

    // The "new Schema(...)" a model is made from: written in the call, or a const of this file.
    function schemaOf(node) {
      if (isNewSchema(node)) return node;
      if (node.type !== 'Identifier') return null;
      let scope = context.sourceCode.getScope(node);
      while (scope && !scope.set.has(node.name)) scope = scope.upper;
      const definition = scope?.set.get(node.name)?.defs[0];
      const isConst = definition?.parent?.kind === 'const';
      return isConst && isNewSchema(definition.node.init) ? definition.node.init : null;
    }

    // Only a name that can be read here counts. Whether it is owned is checked for every
    // "collection" key in the file.
    function namesItsCollection(schema) {
      const options = schema?.arguments[1];
      if (options?.type !== 'ObjectExpression') return false;
      // A spread after the name could replace it.
      if (options.properties.some((property) => property.type !== 'Property')) return false;
      return options.properties.some((property) => nameOf(property, property.key) === 'collection');
    }

    const checkCollection = (node, value) => {
      if (!owned.includes(staticString(value))) report(node, 'otherCollection');
    };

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
      else if (!namesItsCollection(schemaOf(schema))) report(node, 'noCollection');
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
        // schema.set('collection', '...')
        if (name === 'set' && staticString(node.arguments[0]) === 'collection') {
          checkCollection(node, node.arguments[1]);
        }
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
        // The schema option { collection: '...' }, wherever the options are written.
        if (name === 'collection') checkCollection(node, node.value);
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
