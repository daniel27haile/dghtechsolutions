## Arrays

An array is an ordered list. Indexes start at 0.

```js
const scores = [70, 95, 82];
scores[0];            // 70
scores.length;        // 3
scores.push(60);      // add to the end
```

```figure js-array-pipeline
```

Build a new array instead of changing the one you were given:

```js
function onlyEvens(numbers) {
  const result = [];
  for (const n of numbers) {
    if (n % 2 === 0) {
      result.push(n);
    }
  }
  return result;
}
```

To track a "best so far" value, start from the first item, not from `0`:

```js
function largest(numbers) {
  if (numbers.length === 0) return null;
  let best = numbers[0];
  for (const n of numbers) {
    if (n > best) best = n;
  }
  return best;
}
```

Spread copies an array: `const copy = [...numbers]`. It is a new array, so changing `copy` doesn't change `numbers`.

## Objects

An object stores values by name (its **properties**).

```js
const user = { name: 'Ada', age: 36 };
user.name;            // 'Ada'
user['age'];          // 36: use brackets when the key is in a variable
user.city = 'London'; // add a property

for (const key in user) {
  console.log(key, user[key]);
}
Object.keys(user);    // ['name', 'age', 'city']
```

`Object.hasOwn(user, 'name')` checks for the object's **own** property. `{ ...a, ...b }` makes a new object with the properties of both; when a key is in both, `b` wins.

## Methods and this

A function stored on an object is a method. Inside it, `this` is the object it was called on:

```js
const book = {
  title: 'Dune',
  author: 'Frank Herbert',
  describe() {
    return `${this.title} by ${this.author}`;
  },
};
book.describe();   // "Dune by Frank Herbert"
```

Arrow functions don't have their own `this`, so use the method syntax above for methods.

A function can also return an object whose methods share a private variable. This is a **closure**:

```js
function createCounter(start = 0) {
  let value = start;
  return {
    increment() { value++; return value; },
    getValue() { return value; },
  };
}
```

```figure js-this
```

## Default and rest parameters

```js
function orderCoffee(size = 'medium') { … }   // used when the argument is missing
function addAll(...numbers) { … }             // numbers is an array of every argument
```

Optional chaining and `??` read nested data safely: `user?.address?.city ?? 'Unknown'` gives `'Unknown'` instead of crashing when something along the way is missing.

## Pages: elements and events

On a page, JavaScript finds elements and listens for events.

```js
function setupFollowButton(button) {
  button.addEventListener('click', () => {
    button.textContent = button.textContent === 'Follow' ? 'Following' : 'Follow';
  });
}

setupFollowButton(document.querySelector('.follow'));
```

Forms: listen for `submit`, call `event.preventDefault()` so the page doesn't reload, and read `input.value`.

```js
form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  const li = document.createElement('li');
  li.textContent = text;   // textContent, not innerHTML: user text stays text
  list.appendChild(li);
  input.value = '';
});
```

Use `textContent` for text a user typed. With `innerHTML`, typed `<img onerror=…>` would run as code.

```figure js-event-bubbling
```
