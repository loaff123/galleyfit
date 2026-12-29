"""Independent GalleyFit checks on valid inputs. Run with Python assertions enabled."""
from copy import deepcopy
from itertools import product
import json
from pathlib import Path
from random import Random
import subprocess

SEED = 20261229


def _minimum(job):
    # Enumerate every subset of optional source offsets. Newlines are forced.
    source = '\n'.join(job['paragraphs']) + '\n'
    options = [i for i, c in enumerate(source) if c in ' ~']
    if len(options) > 16:
        raise ValueError("Use audit() for jobs with more than 16 discretionary or space breaks")
    fixed = [i for i, c in enumerate(source) if c == '\n']
    best = {}
    w, d = job['width'], job['depth']
    for bits in product((False, True), repeat=len(options)):
        stops = sorted(fixed + [p for p, take in zip(options, bits) if take])
        n = len(stops)
        if n < d + 1 or n > 80:
            continue
        para, start, penalty, last_hyphen = 0, 0, 0, False
        origins = []
        # Any allowed first column covers the whole inset. The resulting
        # capacities are thus known even before choosing a column split.
        for row, stop in enumerate(stops):
            sep = source[stop]
            hyphen = sep == '~'
            if hyphen and last_hyphen:
                break
            used = len(source[start:stop].replace('~', '')) + int(hyphen)
            free = w - (job['inset'] if row < d else 0) - used
            if free < 0:
                break
            origins.append(para)
            if sep == '\n':
                para += 1
            else:
                penalty += free * free + 36 * hyphen
            start, last_hyphen = stop + 1, hyphen
        else:
            for cut in range(max(1, d, n-40), min(41, n)):
                if origins[cut-1] == origins[cut]:
                    p = origins[cut]
                    if min(origins[:cut].count(p), origins[cut:].count(p)) < 2:
                        continue
                score = penalty + 16 * (2*cut-n)**2
                height = max(cut, n-cut)
                best[height] = min(score, best.get(height, score))
    return best


def audit(result):
    """Check feasibility and recompute each score. This does not prove optimality."""
    if not __debug__:
        raise RuntimeError("Enable Python assertions")
    job = result['job']
    source = '\n'.join(job['paragraphs']) + '\n'
    previous = 0
    assert type(result['layouts']) is list
    for layout in result['layouts']:
        left, right = layout['left'], layout['right']
        assert type(left) is type(right) is list and left and right
        assert len(left) >= job['depth']
        h = max(len(left), len(right))
        assert type(layout['height']) is int and layout['height'] == h
        assert previous < h <= 40
        previous = h
        if not left[-1]['end']:
            assert len(left) >= 2 and not left[-2]['end']
            assert len(right) >= 2 and not right[0]['end']
        score = 16 * (len(left) - len(right))**2
        at, hyph = 0, False
        for column in (left, right):
            for i, line in enumerate(column):
                cap = job['width']
                if column is left and i < job['depth']:
                    cap -= job['inset']
                assert type(line['cap']) is int and line['cap'] == cap
                assert type(line['hyphen']) is type(line['end']) is bool
                text = line['text']
                assert type(text) is str and 0 < len(text) <= cap
                if line['hyphen']:
                    assert not hyph and not line['end'] and text.endswith('-')
                    score += 36
                if not line['end']:
                    score += (cap-len(text))**2
                hyph = line['hyphen']
                # Consume the original characters, including any unused markers.
                raw = text[:-1] if hyph else text
                assert raw and raw.strip() == raw
                for c in raw:
                    if source[at:at+1] == '~':
                        at += 1
                    assert source[at:at+1] == c and c != '\n'
                    at += 1
                sep = '\n' if line['end'] else '~' if hyph else ' '
                assert source[at:at+1] == sep
                at += 1
        assert at == len(source)
        assert type(layout['score']) is int and layout['score'] == score
    return True


def check(result):
    """Validate all witnesses and compare the entire exact-height curve."""
    audit(result)
    expected = _minimum(result['job'])
    actual = {x['height']: x['score'] for x in result['layouts']}
    assert expected == actual, (result['job'], expected, actual)
    return True


def _cases():
    def case(*paragraphs, w=12, inset=0, depth=0):
        return dict(width=w, inset=inset, depth=depth, paragraphs=list(paragraphs))

    yield case('A', 'B')
    yield case('A B C D E F')
    yield case('A B C')
    yield case('abc~def~ghi~jkl')
    yield case('abcdefg~hijklmn', 'X')
    yield case('abcdefg~hijklmn~opqrstu', 'X')
    yield case('123456789012', 'X')
    yield case('1234567890123', 'X')
    yield case('a', 'bbbb', 'cccccc', 'ddddddd', inset=6, depth=3)
    yield case('1234567', 'X', inset=6, depth=1)
    yield case(')', '-', 'A & B < > " #', 'z~z-z')
    yield case(*['a']*24, w=64, inset=58, depth=8)
    yield case('A aB~Cx d', 'el~e~phant yel~low', 'A-B C-D', inset=2, depth=1)
    yield case('a b c d e f g h i j k l m n')
    yield case('X aaa~bbb~ccc')
    rng = Random(SEED)
    for i in range(600):
        w = rng.choice([12, 13, 16, 20, 26, 32, 64])
        depth = 0 if i % 3 == 0 else rng.choice([1, 1, 2, 3, 4, 8])
        inset = rng.randint(1, w-6) if depth else 0
        size = rng.randint(4, 12)
        parts = ['']
        for j in range(size):
            if j:
                sep = rng.choice([' ', ' ', ' ', '~', '~', '\n'])
                if sep == '\n':
                    parts.append('')
                else:
                    parts[-1] += sep
            length = rng.randint(1, min(w + (i % 11 == 0), 14))
            parts[-1] += chr(65+j) * length
        yield case(*parts, w=w, inset=inset, depth=depth)


def _damage(results):
    def rejected(bad):
        try:
            check(bad)
        except AssertionError:
            return 1
        raise AssertionError('Corrupted result was accepted')

    caught = 0
    for field, value in [('height', 2), ('score', 1), ('left', [])]:
        bad = deepcopy(results[0])
        bad['layouts'][0][field] = value
        caught += rejected(bad)
    for field, value in [('hyphen', True), ('text', 'B'), ('cap', 13), ('end', False)]:
        bad = deepcopy(results[0])
        bad['layouts'][0]['left'][0][field] = value
        caught += rejected(bad)
    bad = deepcopy(results[1])
    bad['layouts'].pop()
    caught += rejected(bad)
    bad = deepcopy(results[1])
    bad['layouts'].reverse()
    caught += rejected(bad)
    # Legal but suboptimal four-line version of "A B C D E F".
    bad = deepcopy(results[1])
    lines = [dict(text=s, cap=12, end=(i==3), hyphen=False)
             for i, s in enumerate(['A','B','C','D E F'])]
    bad['layouts'][0] = dict(left=lines[:2], right=lines[2:], height=2, score=3*121)
    assert audit(bad)
    caught += rejected(bad)
    # Each invalid composition preserves the copy, column widths and
    # numerical score. Only the independent seam rules can reject it.
    def invalid_split(index, text, cut):
        job = results[index]['job']
        rows = [dict(text=t, cap=12, end=(i == len(text)-1), hyphen=t.endswith('-'))
                for i, t in enumerate(text)]
        cost = sum((12-len(r['text']))**2 + 36*r['hyphen'] for r in rows[:-1])
        layout = dict(left=rows[:cut], right=rows[cut:], height=max(cut,len(rows)-cut),
                      score=cost + 16*(2*cut-len(rows))**2)
        try:
            audit(dict(job=job, layouts=[layout]))
        except AssertionError:
            return 1
        raise AssertionError('Illegal seam accepted')

    caught += invalid_split(2, ['A','B','C'], 1)
    caught += invalid_split(2, ['A','B','C'], 2)
    caught += invalid_split(14, ['X','aaa-','bbb-','ccc'], 2)
    return caught


def main():
    if not __debug__:
        raise RuntimeError('Enable Python assertions')
    jobs = list(_cases())
    program = """
      import {readFileSync} from 'node:fs'
      import {solve} from './core.mjs'
      const jobs=JSON.parse(readFileSync(0,'utf8'))
      console.log(JSON.stringify(jobs.map(job=>solve(job))))
    """
    answers = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', program], input=json.dumps(jobs),
        cwd=Path(__file__).resolve().parent, text=True))
    layouts = unfit = hyphens = splits = 0
    for job, result in zip(jobs, answers, strict=True):
        assert job == result['job']
        check(result)
        unfit += not result['layouts']
        for layout in result['layouts']:
            layouts += 1
            hyphens += sum(r['hyphen'] for r in layout['left'] + layout['right'])
            splits += not layout['left'][-1]['end']
    caught = _damage(answers)
    print(f'PASS seed {SEED}, {len(jobs)} jobs, {unfit} no fit, {layouts} exact heights, '
          f'{hyphens} hyphens, {splits} paragraph splits, {caught} corruptions caught')


if __name__ == '__main__':
    main()
