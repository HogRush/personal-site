/* ============================================================
   知识藏馆 · 数据契约与只读适配层
   浏览器与构建脚本只通过 ArchiveStore 读取本地 ARCHIVE_DATA；
   页面渲染不直接依赖原始数据结构。当前数据源仍是
   /archive-data.js（由 src/pages/archive/archive-data.js 构建）。
   ============================================================ */
(function (root) {
  'use strict';

  var BOOK_FIELDS = ['id', 'group', 'title', 'author', 'status', 'tag', 'cloth', 'intro'];
  var BLOCK_TYPES = { p: true, h3: true, quote: true };

  function isText(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function isRecord(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function validate(raw) {
    var errors = [];
    function fail(path, message) { errors.push(path + ': ' + message); }
    if (!isRecord(raw)) {
      return { ok: false, errors: ['archive data: expected an object'] };
    }
    var collections = ['books', 'thoughts', 'resources'];
    for (var i = 0; i < collections.length; i++) {
      if (!Array.isArray(raw[collections[i]])) fail(collections[i], 'expected an array');
    }
    if (errors.length) return { ok: false, errors: errors };

    var seenIds = Object.create(null);

    function checkId(id, path) {
      if (!isText(id) || !/^[A-Z0-9]+$/.test(id)) {
        fail(path, 'id must be uppercase letters/digits');
        return;
      }
      if (seenIds[id]) fail(path, 'duplicate id ' + id);
      seenIds[id] = true;
    }

    function checkBook(book, path, expectedGroup) {
      if (!isRecord(book)) { fail(path, 'expected an object'); return; }
      for (var f = 0; f < BOOK_FIELDS.length; f++) {
        var field = BOOK_FIELDS[f];
        if (!isText(book[field])) fail(path, 'missing text field ' + field);
      }
      if (book.group !== expectedGroup) fail(path, 'group must be ' + expectedGroup);
      if (typeof book.w !== 'number' || !Number.isFinite(book.w) || book.w <= 0) fail(path, 'w must be a positive number');
      if (typeof book.h !== 'number' || !Number.isFinite(book.h) || book.h <= 0) fail(path, 'h must be a positive number');
      if (!Array.isArray(book.chapters) || !book.chapters.length) {
        fail(path, 'chapters must be a non-empty array');
      } else {
        book.chapters.forEach(function (chapter, ci) {
          var cpath = path + '.chapters[' + ci + ']';
          if (!isRecord(chapter)) { fail(cpath, 'expected an object'); return; }
          if (!isText(chapter.title)) fail(cpath, 'missing title');
          if (!Array.isArray(chapter.blocks) || !chapter.blocks.length) {
            fail(cpath, 'blocks must be a non-empty array');
            return;
          }
          chapter.blocks.forEach(function (block, bi) {
            var bpath = cpath + '.blocks[' + bi + ']';
            if (!isRecord(block)) { fail(bpath, 'expected an object'); return; }
            if (!BLOCK_TYPES[block.type]) fail(bpath, 'unknown block type ' + block.type);
            if (!isText(block.text)) fail(bpath, 'missing text');
          });
        });
      }
      checkId(book.id, path);
    }

    raw.books.forEach(function (book, index) { checkBook(book, 'books[' + index + ']', 'reading'); });
    raw.thoughts.forEach(function (book, index) { checkBook(book, 'thoughts[' + index + ']', 'thought'); });

    raw.resources.forEach(function (resource, index) {
      var path = 'resources[' + index + ']';
      if (!isRecord(resource)) { fail(path, 'expected an object'); return; }
      checkId(resource.id, path);
      if (resource.group !== 'ai' && resource.group !== 'tools') fail(path, 'group must be ai or tools');
      ['title', 'tag', 'intro'].forEach(function (field) {
        if (!isText(resource[field])) fail(path, 'missing text field ' + field);
      });
      if (!Array.isArray(resource.notes) || !resource.notes.length) {
        fail(path, 'notes must be a non-empty array');
      } else {
        resource.notes.forEach(function (note, ni) {
          if (!isText(note)) fail(path + '.notes[' + ni + ']', 'expected a non-empty string');
        });
      }
    });

    return { ok: errors.length === 0, errors: errors };
  }

  function create(raw) {
    if (!validate(raw).ok) return null;
    var books = raw.books.slice();
    var thoughts = raw.thoughts.slice();
    var resources = raw.resources.slice();
    var allBooks = books.concat(thoughts);
    var bookById = Object.create(null);
    var resourceById = Object.create(null);
    allBooks.forEach(function (book) { bookById[book.id] = book; });
    resources.forEach(function (resource) { resourceById[resource.id] = resource; });

    return {
      listBooks: function (group) {
        if (group === undefined) return allBooks.slice();
        if (group === 'reading') return books.slice();
        if (group === 'thought') return thoughts.slice();
        return [];
      },
      getBook: function (id) {
        if (typeof id !== 'string') return null;
        return bookById[id.toUpperCase()] || null;
      },
      resolveBookId: function (segment) {
        if (typeof segment !== 'string') return null;
        var id = segment.toUpperCase();
        return bookById[id] ? id : null;
      },
      listResources: function (group) {
        if (group === undefined) return resources.slice();
        return resources.filter(function (resource) { return resource.group === group; });
      },
      getResource: function (id) {
        if (typeof id !== 'string') return null;
        return resourceById[id.toUpperCase()] || null;
      },
      resolveResourceId: function (segment) {
        if (typeof segment !== 'string') return null;
        var id = segment.toUpperCase();
        return resourceById[id] ? id : null;
      },
      counts: function () {
        return {
          reading: books.length,
          thought: thoughts.length,
          ai: resources.filter(function (r) { return r.group === 'ai'; }).length,
          tools: resources.filter(function (r) { return r.group === 'tools'; }).length
        };
      }
    };
  }

  root.ArchiveStore = {
    validate: validate,
    create: create
  };
})(window);
