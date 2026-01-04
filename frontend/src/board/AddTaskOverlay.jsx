/** Responsible for both submitting the task to the backend and updating the column data within
 * Board.jsx boardData useState.
 */

import React, { useState } from 'react';
import { createTask } from '../utils/requests.js';

const AddTaskOverlay = ({ column, board, onSave, onCancel, setBoardData }) => {
    // State for task-related inputs
    const [title, setTitle] = useState('');
    const [labels, setLabels] = useState('');
    const [description, setDescription] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [repeats, setRepeats] = useState('');

    // Reset all input fields
    const resetForm = () => {
        setTitle('');
        setLabels('');
        setDescription('');
        setDueDate('');
        setRepeats('');
    };

    // Handle form submission
    const handleSubmit = async (e) => {
        e.preventDefault();

        // Create the task object
        const task = {
            title: title.trim(),
            labels: labels.split(',').map(label => label.trim()),
            description: description.trim() || null,
            due_date: dueDate || null,
            repeats: JSON.parse(repeats || '{}'), // Parse repeats as JSON
            completed: false // Default to not completed
        };

        // Validate fields
        if (!task.title || !task.title.trim()) {
            alert("Task title cannot be empty!");
            return;
        }

        try {
            // Submit the task to the backend
            const result = await createTask(task, board, column);
            console.log(result); // Log the success message

            // Update the local state (boardData) with the new task
            setBoardData(prevState => ({
                ...prevState,
                columns: prevState.columns.map(col => {
                    if (col.name === column) {
                        return {
                            ...col,
                            tasks: [...col.tasks, { id: Date.now(), ...task }] // Add the new task
                        };
                    }
                    return col;
                })
            }));

            // Call the onSave callback (if needed)
            onSave(task);

            // Reset the form and close the overlay
            resetForm();
            onCancel();
        } catch (error) {
            console.error('Failed to create task:', error);
            alert('Failed to create task. Please try again.');
        }
    };

    return (
        <div className="card-popup-overlay">
            <div className="card-popup">
                <h3>Add New Task to {column.toUpperCase()}</h3>
                <form onSubmit={handleSubmit}>
                    {/* Title */}
                    <div className="form-group">
                        <label>Title</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Enter task title"
                            required
                        />
                    </div>

                    {/* Labels */}
                    <div className="form-group">
                        <label>Labels (comma-separated)</label>
                        <input
                            type="text"
                            value={labels}
                            onChange={(e) => setLabels(e.target.value)}
                            placeholder="e.g., urgent, bug, feature"
                        />
                    </div>

                    {/* Description */}
                    <div className="form-group">
                        <label>Description</label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Enter task description"
                        />
                    </div>

                    {/* Due Date */}
                    <div className="form-group">
                        <label>Due Date</label>
                        <input
                            type="datetime-local"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                        />
                    </div>

                    {/* Repeats (JSON input) */}
                    <div className="form-group">
                        <label>Repeats (JSON)</label>
                        <input
                            type="text"
                            value={repeats}
                            onChange={(e) => setRepeats(e.target.value)}
                            placeholder='e.g., {"interval": "daily", "count": 5}'
                        />
                    </div>

                    {/* Buttons */}
                    <div className="card-popup-buttons">
                        <button type="submit">Save</button>
                        <button
                            type="button"
                            onClick={() => {
                                onCancel();
                                resetForm();
                            }}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddTaskOverlay;