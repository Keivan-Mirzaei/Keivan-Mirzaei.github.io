local compiler = dofile(quarto.utils.resolve_path("compiler.lua"))
local plot_number = 0
local definitions = {}

local function document_path(name)
  local folder = pandoc.path.directory(quarto.doc.input_file)
  return pandoc.path.normalize(pandoc.path.join({pandoc.system.get_working_directory(), folder, name}))
end

-- Register script files separately so two widget libraries can both be named index.js.
function Meta(meta)
  local config = meta.mathslides
  if not config or not config.widgets then return end
  assert(pandoc.utils.type(config.widgets) == "List", "mathslides.widgets must be a list of local JavaScript files.")
  local loaded = {}
  for index, item in ipairs(config.widgets) do
    local name = pandoc.utils.stringify(item)
    assert(name:match("%.m?js$") and not name:match("^%a[%w+.-]*:"),
      "mathslides.widgets expects a local .js or .mjs file, got " .. name)
    local path = document_path(name)
    if not loaded[path] then
      local file = assert(io.open(path, "rb"), "Cannot open MathSlides widget script: " .. name)
      file:close()
      local script = {path = path}
      if name:match("%.mjs$") then script.attribs = {type = "module"} end
      quarto.doc.add_html_dependency({
        name = "mathslides-widget-" .. index, version = "0.3.0", scripts = {script}
      })
      loaded[path] = true
    end
  end
end

local function resolve_embed(statement)
  local source = statement.source
  if source:match("^https://[^/%s]+") then
    statement.src = source
  else
    assert(not source:match("^%a[%w+.-]*:") and not source:match("^//") and source:lower():match("%.html?$"),
      ("Figure %d: embed needs a local HTML file or an HTTPS embed URL: %s"):format(plot_number, source))
    local file = assert(io.open(document_path(source), "rb"),
      ("Figure %d: cannot open embedded HTML file: %s"):format(plot_number, source))
    statement.srcdoc = assert(file:read("*a"))
    file:close()
  end
  statement.source = nil
end

function CodeBlock(block)
  if not block.classes:includes("mathplot") then return end
  assert(quarto.doc.is_format("html:js"), "A mathplot needs an interactive HTML format such as revealjs.")

  plot_number = plot_number + 1
  local spec, is_definition = compiler.compile(block.text, plot_number, definitions)
  for _, statement in ipairs(spec.statements) do
    if statement.kind == "embed" then resolve_embed(statement) end
  end
  if is_definition then return {} end
  quarto.doc.add_html_dependency({
    name = "mathslides", version = "0.3.0",
    scripts = {"figure.js"}, stylesheets = {"figure.css"}
  })
  -- Captions, string expressions and embedded HTML can all contain closing script tags.
  local json = pandoc.json.encode(spec):gsub("<", "\\u003c")
  return pandoc.RawBlock("html", '<figure class="mathslides-plot">'
    .. '<script type="application/json" class="mathslides-spec">' .. json .. '</script>'
    .. '<noscript>Enable JavaScript to use this activity.</noscript></figure>')
end
