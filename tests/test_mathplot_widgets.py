import json
import shutil
import subprocess
import unittest
from pathlib import Path


EXTENSION = Path(__file__).resolve().parents[1] / "presentations/write-a-talk/_extensions/mathslides"


@unittest.skipUnless(shutil.which("pandoc"), "Needs Pandoc's Lua interpreter")
class MathPlotWidgets(unittest.TestCase):
    def compile(self, source):
        return subprocess.run(
            ["pandoc", "lua", "-e",
             'local compile = dofile("compiler.lua").compile; '
             'io.write(pandoc.json.encode(compile(io.read("*a"), 1)))'],
            cwd=EXTENSION, input=source, capture_output=True, text=True,
        )

    def model(self, source):
        result = self.compile(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def compile_blocks(self, *sources):
        return subprocess.run(
            ["pandoc", "lua", "-e", '''
local compile = dofile("compiler.lua").compile
local registry, results = {}, {}
for index, block in ipairs(pandoc.json.decode(io.read("*a"))) do
  local plot, hidden = compile(block, index, registry)
  results[index] = {hidden=hidden or false, plot=plot}
end
io.write(pandoc.json.encode(results))
'''],
            cwd=EXTENSION, input=json.dumps(sources), capture_output=True, text=True,
        )

    def test_definition_arguments_are_values_and_instances_are_independent(self):
        definition = '''define Bell(mean=1, limit=2, caption="mean", flag=false)
title: mean
x: -limit .. limit
y: 0 .. limit
p = slider(-limit, limit, mean)
v = state(mean)
shown = toggle(flag)
P(x) = (x-mean)^2
shade(P)
on button("Swap mean") set p = v, v = p
w = widget("my-widget", mean=mean)
readout(caption, if(shown, w.mean, "mean"))'''
        result = self.compile_blocks(definition, 'use Bell()', 'use Bell(caption="Cost", mean=-2, limit=4, flag=true)', 'use Bell()')
        self.assertEqual(result.returncode, 0, result.stderr)
        defined, first, second, third = json.loads(result.stdout)
        self.assertEqual(defined, {"hidden": True, "plot": first["plot"]})
        self.assertFalse(first["hidden"])
        self.assertEqual(first, third)
        self.assertEqual(first["plot"]["controls"][1], {"kind": "state", "name": "v", "value": 1})
        plot = second["plot"]
        self.assertEqual(plot["x"], [-4, 4])
        self.assertEqual([c["value"] for c in plot["controls"]], [-2, -2, True])
        self.assertEqual(plot["title"], "mean")
        curve, shade, action, widget, readout = plot["statements"]
        self.assertEqual(curve["expr"], ["^", ["-", ["var", "x"], ["num", -2]], ["num", 2]])
        self.assertEqual(shade, {"kind": "shade", "name": "P"})
        self.assertEqual(action, {"kind": "action", "label": "Swap mean", "assignments": [
            {"name": "p", "expr": ["var", "v"]}, {"name": "v", "expr": ["var", "p"]}]})
        self.assertEqual(widget["props"], {"mean": ["num", -2]})
        self.assertEqual(readout, {"kind": "readout", "label": "Cost",
                         "expr": ["if", ["var", "shown"], ["field", ["var", "w"], "mean"], ["literal", "mean"]]})

    def test_invalid_definitions_and_calls_report_the_source(self):
        definition = 'define Example(first=1)\nv = slider(0, 2, first)'
        for blocks, location in [
            (['use Missing()'], 'Figure 1, mathplot line 1'),
            ([definition, definition], 'Figure 2, mathplot line 1'),
            (['define Broken(a=1, a=2)\nreadout("n", a)'], 'Figure 1, mathplot line 1'),
            (['define Broken(a=1+2)\nreadout("n", a)'], 'Figure 1, mathplot line 1'),
            (['define Broken(a=3)\nv = slider(0, 2, a)'], 'Figure 1, mathplot line 2'),
            (['define Broken(a=1)\na = state(2)'], 'Figure 1, mathplot line 2'),
            ([definition, 'use Example(first="hi")'], 'Figure 2, mathplot line 1'),
            ([definition, 'use Example(other=2)'], 'Figure 2, mathplot line 1'),
            ([definition, 'use Example(first=1, first=2)'], 'Figure 2, mathplot line 1'),
            ([definition, 'use Example(first=3)'], 'use Example, definition line 2'),
            ([definition, 'use Example()\nv = number(1)'], 'Figure 2, mathplot line 1'),
        ]:
            with self.subTest(blocks=blocks):
                result = self.compile_blocks(*blocks)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(location, result.stderr)

    def test_state_types_and_action_targets(self):
        source = '''n = state(2)
s = state("two")
b = state(false)
choiceOfUnit = choice("cm", "m")
on button("Change") set n = n+1, s = "three", b = true, choiceOfUnit = "m"'''
        model = self.model(source)
        self.assertEqual([c["value"] for c in model["controls"]], [2, "two", False, "cm"])
        self.assertEqual([a["name"] for a in model["statements"][0]["assignments"]], ["n", "s", "b", "choiceOfUnit"])
        for line in ['on button("Bad") set clicks = 0', 'on button("Bad") set twice = 0',
                     'on button("Bad") set missing = 0', 'on button("Bad") set n = 0, n = 1', 'shade(n)']:
            with self.subTest(line=line):
                result = self.compile('n = number(4)\nclicks = button("Click")\ntwice = 2*n\n' + line)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('Figure 1, mathplot line 4:', result.stderr)

    def test_actions_and_shading_keep_preexisting_names_in_scope(self):
        curves = '''x: 0 .. 4
y: 0 .. 8
state(x) = x+1
shade(x) = 2*state(x)
set = state(1)
define = set
use = define + 1
on = number(0)
on button("Update") set on=use
shade(shade)'''
        plot = self.model(curves)
        self.assertEqual([c["name"] for c in plot["controls"]], ["on"])
        self.assertEqual(plot["statements"][2], {"kind": "let", "name": "set", "expr": ["call", "state", ["num", 1]]})
        self.assertEqual(plot["statements"][-1], {"kind": "shade", "name": "shade"})

        block = '''define(x) = x^2
use(x) = define(x)
on(x) = use(x)
x: 0 .. 3
y: 0 .. 9
state = 3
shade = state+1
run = state(0)
on button("Start") set run = on(shade)'''
        plot = self.model(block)
        self.assertEqual(plot["controls"], [{"kind": "state", "name": "run", "value": 0}])
        self.assertEqual(plot["statements"][-2]["expr"], ["+", ["var", "state"], ["num", 1]])
        self.assertEqual(plot["statements"][-1]["assignments"], [{"name": "run", "expr": ["call", "on", ["var", "shade"]]}])
        result = self.compile_blocks('define Legacy(state=1)\nstate = number(2)')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("'state' is a definition parameter", result.stderr)

    def test_typed_controls_and_readout_without_axes(self):
        model = self.model(r'''n = number(-2.5)
name = text("Ada\'s \"test\"")
enabled = toggle(false)
mode = choice("sum", "product", "count")
count = button("Add one")
readout("Result", if(n^2 + count >= 3*2, name, "pending"))
''')
        self.assertNotIn("x", model)
        self.assertEqual(model["controls"], [
            {"kind": "number", "name": "n", "value": -2.5},
            {"kind": "text", "name": "name", "value": 'Ada\'s "test"'},
            {"kind": "toggle", "name": "enabled", "value": False},
            {"kind": "choice", "name": "mode", "options": ["sum", "product", "count"], "value": "sum"},
            {"kind": "button", "name": "count", "label": "Add one", "value": 0},
        ])
        self.assertEqual(model["statements"], [{
            "kind": "readout", "label": "Result",
            "expr": ["if", [">=", ["+", ["^", ["var", "n"], ["num", 2]], ["var", "count"]],
                           ["*", ["num", 3], ["num", 2]]], ["var", "name"], ["literal", "pending"]],
        }])

    def test_widget_dependencies_and_embedded_html(self):
        model = self.model('''s = slider(0, 1, 0.5)
sample = widget('wave-reader', amplitude=s)
widget("wave-meter", level=sample.signal.level, enabled=true)
readout("Name", sample.name)
embed("examples/orbit.html", "Orbital paths")
embed("https://example.org/model/", "Population model", 480)
''')
        self.assertEqual(model["statements"], [
            {"kind": "widget", "name": "sample", "tag": "wave-reader", "props": {"amplitude": ["var", "s"]}},
            {"kind": "widget", "tag": "wave-meter", "props": {
                "level": ["field", ["field", ["var", "sample"], "signal"], "level"],
                "enabled": ["literal", True],
            }},
            {"kind": "readout", "label": "Name", "expr": ["field", ["var", "sample"], "name"]},
            {"kind": "embed", "source": "examples/orbit.html", "label": "Orbital paths", "height": 300},
            {"kind": "embed", "source": "https://example.org/model/", "label": "Population model", "height": 480},
        ])
        self.assertEqual(self.model('widget("wave-reader")')["statements"][0]["props"], {})

    def test_comparison_operators_and_nested_conditions(self):
        operators = ["==", "!=", "<", "<=", ">", ">="]
        source = "\n".join(f'readout("{op}", 1+2 {op} 3)' for op in operators)
        expressions = [entry["expr"] for entry in self.model(source)["statements"]]
        for op, expression in zip(operators, expressions):
            self.assertEqual(expression, [op, ["+", ["num", 1], ["num", 2]], ["num", 3]])
        nested = self.model('readout("Decision", if(false, "a", if(true, "b", "c")))')["statements"][0]["expr"]
        self.assertEqual(nested, ["if", ["literal", False], ["literal", "a"],
                                  ["if", ["literal", True], ["literal", "b"], ["literal", "c"]]])

    def test_source_errors_identify_the_declaration(self):
        prefix = 'w = widget("sample-widget")\n'
        for line in [
            'readout("Field", w.__proto__)', 'readout("Field", w.a.constructor)',
            'widget("sample-widget", prototype=true)', 'widget("sample-widget", k=false, k=true)',
            'widget("script")', 'widget("sample-widget", result=future)',
            'w = text("")', 'm = choice("same", "same")', 'm = choice("only")', 'b = toggle(1)',
            'readout("r", if(true, 1))', 'p = "unterminated', 'p = os.execute("hi")',
            'x: 0 .. 1', 'point(1, 2)', 'G(x) = x^2',
            'embed("", "Shape")', 'embed("shape.html", " ")', 'embed("shape.html", "Shape", 0)',
        ]:
            with self.subTest(line=line):
                result = self.compile(prefix + line)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Figure 1, mathplot line 2:", result.stderr)
        for source in ["", "title: Empty", "a = 2"]:
            with self.subTest(source=source):
                self.assertNotEqual(self.compile(source).returncode, 0)
        self.assertEqual(self.model("x: 0 .. 1\ny: 1 .. 2")["statements"], [])
